use crate::model::{self, Accessibility, Browser, DesktopState, EntryPolicy, OpenIntent, PairedOpen, PairLabel, ProfileStatus, SitePolicy};
use crate::planner::{Entry, Kind, Retention, RetentionPreview, RetentionUpdate};
use chrono::NaiveDate;
use crate::schedule::Schedule;
use rusqlite::{params, types::ValueRef, Connection, ErrorCode, OptionalExtension, TransactionBehavior::Immediate};
use sha2::{Digest, Sha256};
use std::{fs, path::Path, thread, time::{Duration, Instant}};
use subtle::ConstantTimeEq;
use uuid::Uuid;

const BUSY_TIMEOUT: Duration = Duration::from_secs(3);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Error {
    Database, Invalid, Unauthorized, Pending, Denied, Unpaired, Stale, PairLimit, OpenFailed, VersionMismatch,
}

impl Error {
    pub fn code(self) -> &'static str {
        match self {
            Self::Database => "database_unavailable", Self::Invalid => "invalid_request",
            Self::Unauthorized => "unauthorized", Self::Pending => "pair_pending", Self::Denied => "pair_denied",
            Self::Unpaired => "unpaired", Self::Stale => "stale_revision",
            Self::PairLimit => "pair_limit", Self::OpenFailed => "desktop_unavailable",
            Self::VersionMismatch => "version_mismatch",
        }
    }
}

impl From<rusqlite::Error> for Error { fn from(_: rusqlite::Error) -> Self { Self::Database } }
impl From<std::io::Error> for Error { fn from(_: std::io::Error) -> Self { Self::Database } }
pub type Result<T, E = Error> = std::result::Result<T, E>;

pub struct Db(Connection, bool);

fn enable_wal(db: &Connection) -> Result<()> {
    // SQLite may skip its busy handler while changing the journal mode.
    let deadline = Instant::now() + BUSY_TIMEOUT;
    loop {
        db.busy_timeout(deadline.saturating_duration_since(Instant::now()))?;
        let mode = db.pragma_update_and_check(None, "journal_mode", "WAL", |row| {
            Ok(row.get_ref(0)? == ValueRef::Text(b"wal"))
        });
        match mode {
            Ok(true) => return Ok(()),
            Ok(false) => (),
            Err(rusqlite::Error::SqliteFailure(error, _))
                if matches!(error.code, ErrorCode::DatabaseBusy | ErrorCode::DatabaseLocked) => (),
            Err(error) => return Err(error.into()),
        }
        let remaining = deadline.saturating_duration_since(Instant::now());
        if remaining.is_zero() { return Err(Error::Database); }
        thread::sleep(remaining.min(Duration::from_millis(25)));
    }
}

impl Db {
    pub fn open_default() -> Result<Self> {
        let path = model::data_path()?;
        #[cfg(debug_assertions)]
        if std::env::var_os("FOCUS_DATA_DIR").is_some()
            && std::env::var_os("FOCUS_FIXTURE_NO_DESKTOP").as_deref() == Some("1".as_ref())
            && std::env::var_os("FOCUS_FIXTURE_ENTRY").as_deref() == Some("1".as_ref())
        {
            return Self::open_entry_fixture(&path);
        }
        Self::open(&path)
    }

    // Normal builds cannot enable entry until packaged pre-load interception is
    // qualified. Disposable Linux verification still exercises the real path.
    #[cfg(debug_assertions)]
    pub fn open_entry_fixture(path: &Path) -> Result<Self> {
        let mut db = Self::open(path)?;
        db.1 = true;
        Ok(db)
    }

    pub fn open(path: &Path) -> Result<Self> {
        fs::create_dir_all(path.parent().ok_or(Error::Database)?)?;
        let mut db = Connection::open(path)?;
        enable_wal(&db)?;
        db.busy_timeout(BUSY_TIMEOUT)?;
        db.pragma_update(None, "foreign_keys", "ON")?;
        let version = |db: &Connection| db.pragma_query_value(None, "user_version", |row| row.get::<_, u32>(0));
        if version(&db)? == 0 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 0 {
                let has_tables: bool = tx.query_row("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table')", [], |r| r.get(0))?;
                if has_tables {
                    // Reserve the write lock before backing up from a separate read connection.
                    let backup = path.with_extension("sqlite3.pre-v1");
                    if !backup.exists() {
                        let source = Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)?;
                        source.backup(rusqlite::MAIN_DB, &backup, None)?;
                    }
                }
                tx.execute_batch(include_str!("../migrations/001.sql"))?;
                for site in model::SITES.iter() {
                    tx.execute("INSERT INTO site VALUES (?1, ?2)", params![site.id, site.label])?;
                    for host in &site.hosts {
                        tx.execute("INSERT INTO site_origin VALUES (?1, ?2)", params![site.id, host])?;
                    }
                    tx.execute("INSERT INTO site_policy(site_id) VALUES (?1)", [site.id])?;
                }
                tx.execute("INSERT INTO site_rule VALUES (?1, ?2, 0)", params![model::YOUTUBE, model::HIDE_SHORTS])?;
                tx.pragma_update(None, "user_version", 1)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 1 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 1 {
                tx.execute_batch(include_str!("../migrations/002.sql"))?;
                tx.pragma_update(None, "user_version", 2)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 2 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 2 {
                tx.execute_batch(include_str!("../migrations/003.sql"))?;
                tx.pragma_update(None, "user_version", 3)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 3 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 3 {
                tx.execute_batch(include_str!("../migrations/004.sql"))?;
                tx.pragma_update(None, "user_version", 4)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 4 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 4 {
                tx.execute_batch(include_str!("../migrations/005.sql"))?;
                tx.pragma_update(None, "user_version", 5)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 5 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 5 {
                tx.execute_batch(include_str!("../migrations/006.sql"))?;
                tx.pragma_update(None, "user_version", 6)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 6 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 6 {
                tx.execute_batch(include_str!("../migrations/007.sql"))?;
                tx.pragma_update(None, "user_version", 7)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 7 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 7 {
                tx.execute_batch(include_str!("../migrations/008.sql"))?;
                tx.pragma_update(None, "user_version", 8)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 8 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 8 {
                tx.execute_batch(include_str!("../migrations/009.sql"))?;
                tx.pragma_update(None, "user_version", 9)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 9 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 9 {
                tx.execute_batch(include_str!("../migrations/010.sql"))?;
                tx.pragma_update(None, "user_version", 10)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 10 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 10 {
                tx.execute_batch(include_str!("../migrations/011.sql"))?;
                tx.pragma_update(None, "user_version", 11)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 11 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 11 {
                tx.execute_batch(include_str!("../migrations/012.sql"))?;
                tx.pragma_update(None, "user_version", 12)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 12 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 12 {
                tx.execute_batch(include_str!("../migrations/013.sql"))?;
                tx.pragma_update(None, "user_version", 13)?;
            }
            tx.commit()?;
        }
        if version(&db)? == 13 {
            let tx = db.transaction_with_behavior(Immediate)?;
            if version(&tx)? == 13 {
                tx.execute_batch(include_str!("../migrations/014.sql"))?;
                tx.pragma_update(None, "user_version", 14)?;
            }
            tx.commit()?;
        }
        if version(&db)? != 14 { return Err(Error::Database); }
        Ok(Self(db, false))
    }

    pub fn planner_day(&self, date: NaiveDate) -> Result<Vec<Entry>> {
        Self::planner_query(&self.0, "WHERE local_date = ?1 ORDER BY wall_time, id", [date.to_string()])
    }

    pub fn planner_range(&self, from: NaiveDate, through: NaiveDate) -> Result<Vec<Entry>> {
        if through < from { return Err(Error::Invalid); }
        Self::planner_query(&self.0,
            "WHERE local_date BETWEEN ?1 AND ?2 ORDER BY local_date, wall_time, id",
            [from.to_string(), through.to_string()],
        )
    }

    pub fn planner_range_count(&self, from: NaiveDate, through: NaiveDate) -> Result<usize> {
        if through < from { return Err(Error::Invalid); }
        Ok(self.0.query_row(
            "SELECT count(*) FROM planner_entry WHERE local_date BETWEEN ?1 AND ?2",
            [from.to_string(), through.to_string()], |row| row.get(0),
        )?)
    }

    pub fn planner_has_alert(&self, id: Uuid) -> Result<bool> {
        Ok(self.0.query_row(
            "SELECT EXISTS(SELECT 1 FROM planner_entry WHERE id = ?1 AND lead IS NOT NULL)",
            [id.as_bytes()],
            |row| row.get(0),
        )?)
    }

    pub fn planner_alerts(&self) -> Result<Vec<Entry>> {
        Self::planner_query(&self.0, "WHERE lead IS NOT NULL", [])
    }

    fn planner_query(db: &Connection, tail: &str, params: impl rusqlite::Params) -> Result<Vec<Entry>> {
        let mut stmt = db.prepare(&format!(
            "SELECT id, kind, title, notes, wall_time, end_time, zone, lead, local_date FROM planner_entry {tail}"
        ))?;
        let mut rows = stmt.query(params)?;
        let mut entries = Vec::new();
        while let Some(row) = rows.next()? {
            let bytes: Vec<u8> = row.get(0)?;
            let kind = match row.get_ref(1)?.as_str().map_err(|_| Error::Database)? {
                "plan" => Kind::Plan, "reminder" => Kind::Reminder, "log" => Kind::Log,
                _ => return Err(Error::Database),
            };
            let parse_time = |index| {
                row.get_ref(index)?.as_str().map_err(|_| Error::Database)?
                    .parse().map_err(|_| Error::Database)
            };
            let date = row.get_ref(8)?.as_str().map_err(|_| Error::Database)?
                .parse().map_err(|_| Error::Database)?;
            entries.push(Entry {
                id: Uuid::from_slice(&bytes).map_err(|_| Error::Database)?,
                kind, title: row.get(2)?, notes: row.get(3)?, date, time: parse_time(4)?,
                end: if row.get_ref(5)? == ValueRef::Null { None } else { Some(parse_time(5)?) },
                zone: row.get(6)?, lead: row.get(7)?,
            });
        }
        Ok(entries)
    }

    pub fn planner_retention(&self) -> Result<Retention> {
        Self::read_retention(&self.0)
    }

    fn read_retention(db: &Connection) -> Result<Retention> {
        match db.query_row("SELECT retention FROM planner_preferences WHERE singleton = 1", [], |row| row.get::<_, u32>(0))? {
            0 => Ok(Retention::Keep), 30 => Ok(Retention::Days30), 90 => Ok(Retention::Days90),
            365 => Ok(Retention::Year), _ => Err(Error::Database),
        }
    }

    fn retention_set(db: &Connection, policy: Retention, today: NaiveDate, now: i64) -> Result<(RetentionPreview, Vec<Entry>)> {
        let cutoff = policy.cutoff(today);
        let mut digest = Sha256::new();
        digest.update(policy.days().to_le_bytes());
        digest.update(Self::read_retention(db)?.days().to_le_bytes());
        let mut entries = Vec::new();
        if let Some(cutoff) = cutoff {
            let date = cutoff.to_string();
            digest.update(date.as_bytes());
            entries = Self::planner_query(db, "WHERE local_date < ?1 ORDER BY local_date, wall_time, id", [date])?;
            entries.retain(|entry| {
                // If time-zone data became unreadable, protect the entry.
                let Ok(times) = entry.validate() else { return false };
                let alert = entry.lead.map(|lead| times.time_at - i64::from(lead) * 60);
                times.time_at <= now && times.end_at.is_none_or(|end| end <= now) &&
                    alert.is_none_or(|at| at <= now)
            });
            for entry in &entries { digest.update(entry.id.as_bytes()); }
        }
        let token = format!("{:x}", digest.finalize());
        Ok((RetentionPreview { cutoff, count: entries.len(), token }, entries))
    }

    pub fn planner_retention_preview(&self, policy: Retention, today: NaiveDate, now: i64) -> Result<RetentionPreview> {
        Ok(Self::retention_set(&self.0, policy, today, now)?.0)
    }

    pub fn planner_retention_export(&self, policy: Retention, today: NaiveDate, now: i64, token: &str) -> Result<Option<Vec<Entry>>> {
        let (preview, entries) = Self::retention_set(&self.0, policy, today, now)?;
        Ok((preview.token == token).then_some(entries))
    }

    fn remove_retained(db: &Connection, entries: &[Entry]) -> Result<()> {
        let mut stmt = db.prepare("DELETE FROM planner_entry WHERE id = ?1")?;
        for entry in entries { stmt.execute([entry.id.as_bytes()])?; }
        Ok(())
    }

    pub fn apply_planner_retention(&mut self, policy: Retention, today: NaiveDate, now: i64, token: Option<&str>) -> Result<RetentionUpdate> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        let current = Self::read_retention(&tx)?;
        if policy != Retention::Keep && (current == Retention::Keep || policy.days() < current.days()) {
            let (preview, entries) = Self::retention_set(&tx, policy, today, now)?;
            if token != Some(preview.token.as_str()) { return Ok(RetentionUpdate::Changed(preview)); }
            Self::remove_retained(&tx, &entries)?;
        }
        tx.execute("UPDATE planner_preferences SET retention = ?1 WHERE singleton = 1", [policy.days()])?;
        tx.commit()?;
        Ok(RetentionUpdate::Applied)
    }

    pub fn clean_planner_retention(&mut self, today: NaiveDate, now: i64) -> Result<usize> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        let policy = Self::read_retention(&tx)?;
        let (_, entries) = Self::retention_set(&tx, policy, today, now)?;
        Self::remove_retained(&tx, &entries)?;
        tx.commit()?;
        Ok(entries.len())
    }

    pub fn save_planner_entry(&mut self, entry: &Entry) -> Result<()> {
        entry.validate().map_err(|_| Error::Invalid)?;
        let kind = match entry.kind { Kind::Plan => "plan", Kind::Reminder => "reminder", Kind::Log => "log" };
        self.0.execute(
            "INSERT INTO planner_entry(id, kind, title, notes, local_date, wall_time, end_time, zone, lead)
             VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, title=excluded.title, notes=excluded.notes,
                local_date=excluded.local_date, wall_time=excluded.wall_time, end_time=excluded.end_time,
                zone=excluded.zone, lead=excluded.lead",
            params![entry.id.as_bytes(), kind, entry.title, entry.notes, entry.date.to_string(),
                entry.time.to_string(), entry.end.map(|time| time.to_string()), entry.zone, entry.lead],
        )?;
        Ok(())
    }

    pub fn delete_planner_entry(&mut self, id: Uuid) -> Result<()> {
        self.0.execute("DELETE FROM planner_entry WHERE id = ?1", [id.as_bytes()])?;
        Ok(())
    }

    pub fn schedules(&self) -> Result<Vec<Schedule>> {
        let mut stmt = self.0.prepare("SELECT id, first_date, wall_time, zone, weekdays FROM grace_schedule")?;
        let rows = stmt.query_map([], |row| {
            Ok(Schedule {
                id: Uuid::from_bytes(row.get(0)?),
                date: row.get(1)?,
                time: row.get(2)?,
                zone: row.get(3)?,
                weekdays: row.get(4)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn save_schedule(&mut self, schedule: &Schedule) -> Result<()> {
        self.0.execute(
            "INSERT INTO grace_schedule VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET first_date=excluded.first_date,
             wall_time=excluded.wall_time, zone=excluded.zone, weekdays=excluded.weekdays",
            params![schedule.id.as_bytes(), schedule.date, schedule.time, schedule.zone, schedule.weekdays],
        )?;
        Ok(())
    }

    pub fn delete_schedule(&mut self, id: Uuid) -> Result<()> {
        self.0.execute("DELETE FROM grace_schedule WHERE id=?1", [id.as_bytes()])?;
        Ok(())
    }

    pub fn claim_schedule(&mut self, schedule: &Schedule, due: i64) -> Result<Option<Uuid>> {
        let id = Uuid::new_v4();
        let inserted = self.0.execute(
            "INSERT INTO grace_occurrence(schedule_id,due,request_id)
             SELECT id,?6,?7 FROM grace_schedule WHERE id=?1 AND first_date=?2
             AND wall_time=?3 AND zone=?4 AND weekdays IS ?5
             ON CONFLICT(schedule_id,due) DO NOTHING",
            params![schedule.id.as_bytes(), schedule.date, schedule.time, schedule.zone,
                schedule.weekdays, due, id.as_bytes()],
        )?;
        Ok((inserted != 0).then_some(id))
    }

    pub fn finish_schedule_occurrence(&mut self, id: Uuid, outcome: &str) -> Result<()> {
        self.0.execute("UPDATE grace_occurrence SET outcome=?2 WHERE request_id=?1", params![id.as_bytes(), outcome])?;
        Ok(())
    }

    pub fn latest_schedule_outcome(&self, schedule: &Schedule) -> Result<Option<String>> {
        let mut stmt = self.0.prepare(
            "SELECT due, outcome FROM grace_occurrence WHERE schedule_id=?1 ORDER BY due DESC",
        )?;
        let mut rows = stmt.query([schedule.id.as_bytes()])?;
        while let Some(row) = rows.next()? {
            let due: i64 = row.get(0)?;
            if schedule.next_after(due - 1)?.is_some_and(|date| date.timestamp() == due) {
                return Ok(Some(row.get(1)?));
            }
        }
        Ok(None)
    }

    pub fn policy(&self) -> Result<(u64, bool)> { policy(&self.0) }

    pub fn legacy_policy(&self) -> Result<(u64, bool)> {
        let tx = self.0.unchecked_transaction()?;
        if requires_update(&tx)? || requires_v3(&tx)? || requires_v5(&tx)? { return Err(Error::VersionMismatch); }
        policy(&tx)
    }

    pub fn snapshot(&self, after: Option<u64>, version: u16) -> Result<(u64, Option<(Vec<SitePolicy>, Accessibility)>)> {
        let tx = self.0.unchecked_transaction()?;
        if !self.1 && has_entry_policy(&tx)? { return Err(Error::VersionMismatch); }
        if version < 3 && requires_v3(&tx)? { return Err(Error::VersionMismatch); }
        if version < 5 && requires_v5(&tx)? { return Err(Error::VersionMismatch); }
        if version < 6 && requires_v6(&tx)? { return Err(Error::VersionMismatch); }
        if version < 7 && requires_v7(&tx)? { return Err(Error::VersionMismatch); }
        if version < 8 && requires_v8(&tx)? { return Err(Error::VersionMismatch); }
        if version < 9 && requires_v9(&tx)? { return Err(Error::VersionMismatch); }
        if version < 10 && requires_v10(&tx)? { return Err(Error::VersionMismatch); }
        let revision = policy(&tx)?.0;
        let snapshot = if after == Some(revision) { None } else {
            Some((site_policies(&tx, version)?, accessibility(&tx)?))
        };
        Ok((revision, snapshot))
    }

    pub fn designate_site(&mut self, hostname: &str) -> Result<String> {
        let host = model::normalize_host(hostname).ok_or(Error::Invalid)?;
        let tx = self.0.transaction_with_behavior(Immediate)?;
        if let Some(id) = tx.query_row("SELECT site_id FROM site_origin WHERE hostname=?1", [&host], |row| row.get(0)).optional()? {
            return Ok(id);
        }
        // Bound snapshots, acknowledgement frames and browser rule counts.
        if tx.query_row("SELECT count(*) FROM site WHERE id LIKE 'custom:%'", [], |row| row.get::<_, u32>(0))? >= 48 {
            return Err(Error::Invalid);
        }
        let id = format!("custom:{host}");
        tx.execute("INSERT INTO site VALUES(?1,?2)", params![id, host])?;
        tx.execute("INSERT INTO site_origin VALUES(?1,?2)", params![id, host])?;
        tx.execute("INSERT INTO site_policy(site_id) VALUES(?1)", [&id])?;
        bump(&tx, &id)?;
        tx.commit()?;
        Ok(id)
    }

    pub fn set_grayscale(&mut self, revision: u64, site: &str, value: bool) -> Result<()> {
        self.edit_site(revision, site, "UPDATE site_policy SET grayscale=?2 WHERE site_id=?1 AND grayscale<>?2", value)
    }

    pub fn set_entry(&mut self, revision: u64, site: &str, value: EntryPolicy) -> Result<()> {
        if matches!(value, EntryPolicy::Pause { seconds, .. } if !(5..=600).contains(&seconds)) { return Err(Error::Invalid); }
        if !self.1 && value != EntryPolicy::Allow { return Err(Error::VersionMismatch); }
        self.edit_site(revision, site, "UPDATE site_policy SET entry=?2 WHERE site_id=?1 AND entry<>?2",
            serde_json::to_string(&value).map_err(|_| Error::Invalid)?)
    }

    pub fn set_accessibility(&mut self, revision: u64, value: Accessibility) -> Result<()> {
        if !(15..=600).contains(&value.hold_seconds) { return Err(Error::Invalid); }
        let tx = self.0.transaction_with_behavior(Immediate)?;
        if policy(&tx)?.0 != revision { return Err(Error::Stale); }
        if accessibility(&tx)? != value {
            tx.execute("UPDATE meta SET hold_seconds=?1, two_step_confirmation=?2, revision=revision+1 WHERE singleton=1",
                params![value.hold_seconds, value.two_step_confirmation])?;
        }
        tx.commit()?;
        Ok(())
    }

    fn edit_site(&mut self, revision: u64, site: &str, sql: &str, value: impl rusqlite::ToSql) -> Result<()> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        if policy(&tx)?.0 != revision { return Err(Error::Stale); }
        if !site_exists(&tx, site)? { return Err(Error::Invalid); }
        if tx.execute(sql, params![site, value])? != 0 { bump(&tx, site)?; }
        tx.commit()?;
        Ok(())
    }

    pub fn begin_pair(&mut self, id: &str, browser: Browser, label: &str, token: &str) -> Result<()> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        let now = model::now();
        tx.execute("DELETE FROM pending_pair WHERE expires_at <= ?1", [now])?;
        if tx.query_row("SELECT 1 FROM profile WHERE id=?1", [id], |_| Ok(())).optional()?.is_some() {
            return Err(Error::Unauthorized);
        }
        let existing = tx.query_row("SELECT browser, label, token_hash, denied FROM pending_pair WHERE id=?1", [id], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Vec<u8>>(2)?, r.get::<_, bool>(3)?))
        }).optional()?;
        if let Some((kind, previous_label, hash, denied)) = existing {
            verify_token(&hash, token)?;
            if kind != browser.as_str() || previous_label != label { return Err(Error::Unauthorized); }
            return if denied { Err(Error::Denied) } else { Ok(()) };
        }
        let count: u32 = tx.query_row("SELECT count(*) FROM pending_pair WHERE denied=0", [], |r| r.get(0))?;
        if count >= 16 { return Err(Error::PairLimit); }
        let hash = Sha256::digest(token);
        let request_id = Uuid::new_v4().to_string();
        tx.execute("INSERT INTO pending_pair(id,browser,label,token_hash,expires_at,request_id) VALUES(?1,?2,?3,?4,?5,?6)",
            params![id, browser.as_str(), label, hash.as_slice(), now + model::PAIR_SECONDS, request_id])?;
        tx.commit()?;
        Ok(())
    }

    pub fn decide_pair(&mut self, request_id: &str, approve: bool, label: Option<&str>) -> Result<()> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        let now = model::now();
        let changed = if approve {
            tx.execute("INSERT INTO profile(id,label,browser,token_hash)
                SELECT id,COALESCE(?3,label),browser,token_hash FROM pending_pair WHERE request_id=?1 AND expires_at>?2 AND denied=0",
                params![request_id, now, label])?
        } else {
            tx.execute("UPDATE pending_pair SET denied=1 WHERE request_id=?1 AND expires_at>?2 AND denied=0", params![request_id, now])?
        };
        if changed == 0 { return Err(Error::Invalid); }
        if approve { tx.execute("DELETE FROM pending_pair WHERE request_id=?1", [request_id])?; }
        tx.commit()?;
        Ok(())
    }

    pub fn hello(&mut self, id: &str, gecko: bool, token: &str, session: &str, protocol: u16) -> Result<u64> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        let now = model::now();
        let found = tx.query_row("SELECT token_hash, revoked, browser IN ('firefox','zen') FROM profile WHERE id=?1", [id], |r| {
            Ok((r.get::<_, Vec<u8>>(0)?, r.get::<_, bool>(1)?, r.get::<_, bool>(2)?))
        }).optional()?;
        let Some((hash, revoked, is_gecko)) = found else {
            let pending = tx.query_row("SELECT token_hash, denied, browser IN ('firefox','zen') FROM pending_pair WHERE id=?1 AND expires_at>?2",
                params![id, now], |r| Ok((r.get::<_, Vec<u8>>(0)?, r.get::<_, bool>(1)?, r.get::<_, bool>(2)?))).optional()?;
            if let Some((hash, denied, is_gecko)) = pending {
                verify_token(&hash, token)?;
                if gecko != is_gecko { return Err(Error::Unauthorized); }
                return Err(if denied { Error::Denied } else { Error::Pending });
            }
            return Err(Error::Unauthorized);
        };
        verify_token(&hash, token)?;
        if gecko != is_gecko { return Err(Error::Unauthorized); }
        if revoked { return Err(Error::Unpaired); }
        tx.execute("INSERT INTO profile_runtime(profile_id,session_id,expires_at,protocol) VALUES (?1,?2,?3,?4)
            ON CONFLICT(profile_id) DO UPDATE SET session_id=excluded.session_id, expires_at=excluded.expires_at,
            protocol=excluded.protocol, ack_revision=NULL, origins='[]' WHERE session_id<>excluded.session_id",
            params![id, session, now + model::LEASE_SECONDS, protocol])?;
        let revision = policy(&tx)?.0;
        tx.commit()?;
        Ok(revision)
    }

    pub fn check_session(&self, id: &str, session: &str) -> Result<()> { check_session(&self.0, id, session) }

    pub fn heartbeat(&mut self, id: &str, session: &str) -> Result<u64> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        check_session(&tx, id, session)?;
        tx.execute("UPDATE profile_runtime SET expires_at=?3 WHERE profile_id=?1 AND session_id=?2",
            params![id, session, model::now() + model::LEASE_SECONDS])?;
        let revision = policy(&tx)?.0;
        tx.commit()?;
        Ok(revision)
    }

    pub fn close_session(&mut self, id: &str, session: &str) -> Result<()> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        tx.execute("DELETE FROM profile_runtime WHERE profile_id=?1 AND session_id=?2", params![id, session])?;
        tx.commit()?;
        Ok(())
    }

    pub fn applied(&mut self, id: &str, session: &str, revision: u64, origins: &[String]) -> Result<()> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        check_session(&tx, id, session)?;
        let protocol: u16 = tx.query_row("SELECT protocol FROM profile_runtime WHERE profile_id=?1", [id], |r| r.get(0))?;
        if (protocol == 1 && requires_update(&tx)?) || (protocol < 3 && requires_v3(&tx)?) { return Err(Error::VersionMismatch); }
        if protocol < 4 && requires_chromium_block(&tx, id)? { return Err(Error::VersionMismatch); }
        if protocol < 5 && requires_v5(&tx)? { return Err(Error::VersionMismatch); }
        if protocol < 6 && requires_v6(&tx)? { return Err(Error::VersionMismatch); }
        if protocol < 7 && requires_v7(&tx)? { return Err(Error::VersionMismatch); }
        if protocol < 8 && requires_v8(&tx)? { return Err(Error::VersionMismatch); }
        if protocol < 9 && requires_v9(&tx)? { return Err(Error::VersionMismatch); }
        if protocol < 10 && requires_v10(&tx)? { return Err(Error::VersionMismatch); }
        if !self.1 && has_entry_policy(&tx)? { return Err(Error::VersionMismatch); }
        if policy(&tx)?.0 != revision { return Err(Error::Stale); }
        let mut check = tx.prepare("SELECT EXISTS(SELECT 1 FROM site_origin WHERE hostname=?1)")?;
        for origin in origins {
            let host = model::origin_host(origin).ok_or(Error::Invalid)?;
            if !check.query_row([host], |r| r.get::<_, bool>(0))? { return Err(Error::Invalid); }
        }
        drop(check);
        let origins = serde_json::to_string(origins).map_err(|_| Error::Invalid)?;
        tx.execute("UPDATE profile_runtime SET ack_revision=?3, origins=?4 WHERE profile_id=?1 AND session_id=?2",
            params![id, session, revision, origins])?;
        tx.commit()?;
        Ok(())
    }

    pub fn set_hide_shorts(&mut self, expected_revision: u64, enabled: bool) -> Result<()> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        let (revision, current) = policy(&tx)?;
        if expected_revision != revision { return Err(Error::Stale); }
        if current == enabled { return Ok(()); }
        bump(&tx, model::YOUTUBE)?;
        tx.execute("UPDATE site_rule SET enabled=?2 WHERE site_id=?1 AND rule_id=?3", params![model::YOUTUBE, enabled, model::HIDE_SHORTS])?;
        tx.commit()?;
        Ok(())
    }

    pub fn set_content_rules(&mut self, expected_revision: u64, rules: model::ContentRules) -> Result<()> {
        use model::ContentRules::*;
        use model::NavigationMode;
        use model::FacebookReelsMode;
        let facebook_mode = match rules { Facebook { reels_mode } => Some(reels_mode), _ => None };
        let (site, flags, navigation_mode) = match rules {
            X { hide_for_you: true, open_following: true } |
            Reddit { hide_recommendations: true, hide_all_home: true } => return Err(Error::Invalid),
            X { hide_for_you, open_following } =>
                ("x", Some([("x.hide-for-you", hide_for_you), ("x.open-following", open_following)]), None),
            Reddit { hide_recommendations, hide_all_home } =>
                ("reddit", Some([("reddit.hide-recommendations", hide_recommendations), ("reddit.hide-all-home", hide_all_home)]), None),
            Youtube { hide_shorts, hide_home_recommendations, navigation_mode } =>
                (model::YOUTUBE, Some([(model::HIDE_SHORTS, hide_shorts), ("youtube.hide-home-recommendations", hide_home_recommendations)]), navigation_mode),
            Instagram { hide_suggested_home, hide_reels_discovery, navigation_mode } =>
                ("instagram", Some([("instagram.hide-suggested-home", hide_suggested_home), ("instagram.hide-reels-discovery", hide_reels_discovery)]), navigation_mode),
            Tiktok { navigation_mode } => ("tiktok", None, Some(navigation_mode)),
            Facebook { .. } => ("facebook", None, None),
            Linkedin { .. } => ("linkedin", None, None),
            GoogleSearch { .. } => ("google-search", None, None),
        };
        let tx = self.0.transaction_with_behavior(Immediate)?;
        if policy(&tx)?.0 != expected_revision { return Err(Error::Stale); }
        let mut changed = 0;
        for (id, enabled) in flags.into_iter().flatten() {
            changed += tx.execute("UPDATE site_rule SET enabled=?3 WHERE site_id=?1 AND rule_id=?2 AND enabled<>?3",
                params![site, id, enabled])?;
        }
        if let Linkedin { hide_news } = rules {
            changed += tx.execute("UPDATE site_rule SET enabled=?1 WHERE rule_id='linkedin.hide-news' AND enabled<>?1", [hide_news])?;
        }
        if let GoogleSearch { hide_ai_overviews } = rules {
            changed += tx.execute("UPDATE site_rule SET enabled=?1 WHERE rule_id='google-search.hide-ai-overviews' AND enabled<>?1", [hide_ai_overviews])?;
        }
        if let Some(mode) = navigation_mode {
            for (suffix, enabled) in [
                (".lock-opened-videos", mode == NavigationMode::OpenedVideos),
                (".lock-all-short-video-viewers", mode == NavigationMode::AllShortVideoViewers),
            ] {
                changed += tx.execute("UPDATE site_rule SET enabled=?3
                    WHERE site_id=?1 AND rule_id=?1||?2 AND enabled<>?3", params![site, suffix, enabled])?;
            }
        }
        if let Some(mode) = facebook_mode {
            for (id, enabled) in [
                ("facebook.hide-reels-home-shelves", mode == FacebookReelsMode::HideHomeShelves),
                ("facebook.hide-reels-discovery", mode == FacebookReelsMode::HideDiscovery),
                ("facebook.block-all-reels", mode == FacebookReelsMode::BlockAllReels),
            ] {
                changed += tx.execute("UPDATE site_rule SET enabled=?2 WHERE site_id='facebook' AND rule_id=?1 AND enabled<>?2",
                    params![id, enabled])?;
            }
        }
        if changed != 0 { bump(&tx, site)?; }
        tx.commit()?;
        Ok(())
    }

    pub fn revoke(&mut self, id: &str) -> Result<()> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        tx.execute("UPDATE profile SET revoked=1 WHERE id=?1", [id])?;
        tx.execute("DELETE FROM profile_runtime WHERE profile_id=?1", [id])?;
        tx.commit()?;
        Ok(())
    }

    pub fn state(&self) -> Result<DesktopState> {
        let tx = self.0.unchecked_transaction()?;
        let now = model::now();
        let (revision, hide_shorts) = policy(&tx)?;
        let pending = {
            let mut q = tx.prepare("SELECT request_id,label,browser FROM pending_pair WHERE expires_at>?1 AND denied=0 ORDER BY rowid")?;
            let rows = q.query_map([now], |r| Ok(PairLabel { id: r.get(0)?, label: r.get(1)?, browser: r.get(2)? }))?;
            rows.collect::<rusqlite::Result<Vec<_>>>()?
        };
        let profiles = {
            let update_required = requires_update(&tx)?;
            let v3_required = requires_v3(&tx)?;
            let v5_required = requires_v5(&tx)?;
            let v6_required = requires_v6(&tx)?;
            let v7_required = requires_v7(&tx)?;
            let v8_required = requires_v8(&tx)?;
            let v9_required = requires_v9(&tx)?;
            let v10_required = requires_v10(&tx)?;
            let block = has_block_policy(&tx)?;
            let entry_unsupported = !self.1 && has_entry_policy(&tx)?;
            let mut q = tx.prepare("SELECT p.id,p.label,p.browser,r.session_id IS NOT NULL,r.ack_revision,r.origins,r.protocol
                FROM profile p LEFT JOIN profile_runtime r ON r.profile_id=p.id AND r.expires_at>?1
                WHERE NOT p.revoked ORDER BY p.rowid")?;
            let rows = q.query_map([now], |r| {
                let browser: String = r.get(2)?;
                let gecko = matches!(browser.as_str(), "firefox" | "zen");
                Ok(ProfileStatus {
                    id: r.get(0)?, label: r.get(1)?, browser, online: r.get(3)?, ack_revision: r.get(4)?,
                    protocol: r.get(6)?,
                    update_required: r.get::<_, Option<u16>>(6)?.is_some_and(|v| entry_unsupported || (v == 1 && update_required)
                        || (v < 3 && v3_required) || (v < 4 && block && !gecko) || (v < 5 && v5_required)
                        || (v < 6 && v6_required) || (v < 7 && v7_required) || (v < 8 && v8_required) || (v < 9 && v9_required)
                        || (v < 10 && v10_required)),
                    origins: r.get::<_, Option<String>>(5)?.map(|value| serde_json::from_str(&value)).transpose()
                        .map_err(|err| rusqlite::Error::FromSqlConversionFailure(5, rusqlite::types::Type::Text, Box::new(err)))?.unwrap_or_default(),
                })
            })?;
            rows.collect::<rusqlite::Result<Vec<_>>>()?
        };
        let sites = site_policies(&tx, crate::protocol::VERSION)?;
        let accessibility = accessibility(&tx)?;
        tx.commit()?;
        Ok(DesktopState { revision, hide_shorts, accessibility, pending, profiles, sites, entry_available: self.1 })
    }

    pub fn request_open(&mut self, id: &str, session: &str, site_id: Option<&str>) -> Result<()> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        check_session(&tx, id, session)?;
        if let Some(site) = site_id {
            if !site_exists(&tx, site)? { return Err(Error::Invalid); }
        }
        tx.execute("INSERT OR REPLACE INTO open_intent VALUES(1,?1,?2)", params![site_id, model::now() + 20])?;
        tx.commit()?;
        Ok(())
    }

    pub fn take_open(&mut self) -> Result<Option<OpenIntent>> {
        if !self.0.query_row("SELECT EXISTS(SELECT 1 FROM open_intent)", [], |r| r.get::<_,bool>(0))? { return Ok(None); }
        let tx = self.0.transaction_with_behavior(Immediate)?;
        let result = tx.query_row("DELETE FROM open_intent RETURNING site_id, expires_at", [], |r| {
            Ok((OpenIntent { site_id: r.get(0)? }, r.get::<_, u64>(1)?))
        }).optional()?;
        tx.commit()?;
        Ok(result.filter(|(_, expires)| *expires > model::now()).map(|(intent, _)| intent))
    }

    pub fn enqueue_browser_open(&mut self, profile: &str, site: &str, revision: u64) -> Result<String> {
        let destination = model::SITES.iter().find(|candidate| candidate.id == site).ok_or(Error::Invalid)?;
        let home = destination.home.ok_or(Error::Invalid)?;
        let end = home[8..].find('/').map_or(home.len(), |index| 8 + index);
        let origin = format!("{}/*", &home[..end]);
        let tx = self.0.transaction_with_behavior(Immediate)?;
        if policy(&tx)?.0 != revision { return Err(Error::Stale); }
        let now = model::now();
        let session: String = tx.query_row("SELECT r.session_id FROM profile_runtime r JOIN profile p ON p.id=r.profile_id
            WHERE p.id=?1 AND NOT p.revoked AND r.expires_at>?2 AND r.protocol>=?5 AND r.ack_revision=?3
            AND EXISTS(SELECT 1 FROM json_each(r.origins) WHERE value=?4)",
            params![profile, now, revision, origin, destination.home_since.unwrap_or(5)], |r| r.get(0)).optional()?.ok_or(Error::Unauthorized)?;
        tx.execute("DELETE FROM paired_open WHERE expires_at<=?1", [now])?;
        let id = Uuid::new_v4().to_string();
        tx.execute("INSERT INTO paired_open(id, profile_id, session_id, site_id, revision, expires_at) VALUES(?1,?2,?3,?4,?5,?6)",
            params![id, profile, session, site, revision, now+8])?;
        tx.commit()?;
        Ok(id)
    }

    pub fn deliver_browser_open(&mut self, profile: &str, session: &str) -> Result<Option<PairedOpen>> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        check_session(&tx, profile, session)?;
        let intent = tx.query_row("UPDATE paired_open SET delivered=1 WHERE id=(
            SELECT id FROM paired_open WHERE profile_id=?1 AND session_id=?2 AND expires_at>?3 AND delivered=0
              AND revision=(SELECT revision FROM meta WHERE singleton=1) ORDER BY rowid LIMIT 1
            ) RETURNING id,site_id,revision,expires_at", params![profile, session, model::now()], |r| {
            Ok(PairedOpen { request_id: r.get(0)?, site_id: r.get(1)?, revision: r.get(2)?, expires_at: r.get(3)? })
        }).optional()?;
        tx.commit()?;
        Ok(intent)
    }

    pub fn report_browser_open(&mut self, profile: &str, session: &str, id: &str, opened: bool) -> Result<()> {
        let tx = self.0.transaction_with_behavior(Immediate)?;
        check_session(&tx, profile, session)?;
        let changed = tx.execute("UPDATE paired_open SET opened=?4 WHERE profile_id=?1 AND session_id=?2 AND id=?3
            AND delivered=1 AND expires_at>?5 AND opened IS NULL", params![profile, session, id, opened, model::now()])?;
        if changed != 1 { return Err(Error::Invalid); }
        tx.commit()?;
        Ok(())
    }

    pub fn browser_open_state(&self, id: &str) -> Result<Option<bool>> {
        let state = self.0.query_row("SELECT opened, expires_at>?2 AND revision=(SELECT revision FROM meta WHERE singleton=1)
            AND EXISTS(SELECT 1 FROM profile_runtime r WHERE r.profile_id=o.profile_id AND r.session_id=o.session_id AND r.expires_at>?2)
            FROM paired_open o WHERE id=?1", params![id, model::now()], |r| {
            Ok((r.get::<_, Option<bool>>(0)?, r.get::<_, bool>(1)?))
        }).optional()?;
        Ok(match state { Some((opened, true)) => opened, Some((Some(true), false)) => Some(true), _ => Some(false) })
    }
}

fn policy(conn: &Connection) -> Result<(u64, bool)> {
    Ok(conn.query_row("SELECT revision,enabled FROM meta CROSS JOIN site_rule WHERE site_id=?1 AND rule_id=?2",
        params![model::YOUTUBE,model::HIDE_SHORTS], |r| Ok((r.get(0)?,r.get(1)?)))?)
}

fn accessibility(conn: &Connection) -> Result<Accessibility> {
    Ok(conn.query_row("SELECT hold_seconds, two_step_confirmation FROM meta WHERE singleton=1", [], |r| {
        Ok(Accessibility { hold_seconds: r.get(0)?, two_step_confirmation: r.get(1)? })
    })?)
}

fn requires_v3(conn: &Connection) -> Result<bool> {
    Ok(conn.query_row("SELECT hold_seconds<>15 OR two_step_confirmation<>0 OR EXISTS(
        SELECT 1 FROM site_policy WHERE json_extract(entry,'$.mode')='pause' AND json_extract(entry,'$.finish')='manual'
    ) FROM meta WHERE singleton=1", [], |r| r.get(0))?)
}

fn requires_v5(conn: &Connection) -> Result<bool> {
    Ok(conn.query_row("SELECT EXISTS(SELECT 1 FROM site_rule WHERE enabled AND rule_id<>?1)",
        [model::HIDE_SHORTS], |r| r.get(0))?)
}

fn requires_v6(conn: &Connection) -> Result<bool> {
    Ok(conn.query_row("SELECT EXISTS(SELECT 1 FROM site_rule WHERE enabled AND site_id='instagram')", [], |r| r.get(0))?)
}

fn requires_v7(conn: &Connection) -> Result<bool> {
    Ok(conn.query_row("SELECT EXISTS(SELECT 1 FROM site_rule WHERE enabled
        AND rule_id IN (site_id||'.lock-opened-videos', site_id||'.lock-all-short-video-viewers'))",
        [], |r| r.get(0))?)
}

fn requires_v8(conn: &Connection) -> Result<bool> {
    Ok(conn.query_row("SELECT EXISTS(SELECT 1 FROM site_rule WHERE enabled AND site_id='facebook')", [], |r| r.get(0))?)
}

fn requires_v9(conn: &Connection) -> Result<bool> {
    Ok(conn.query_row("SELECT EXISTS(SELECT 1 FROM site_rule WHERE enabled AND rule_id='linkedin.hide-news')", [], |r| r.get(0))?)
}

fn requires_v10(conn: &Connection) -> Result<bool> {
    Ok(conn.query_row("SELECT EXISTS(SELECT 1 FROM site_rule WHERE enabled AND rule_id='google-search.hide-ai-overviews')", [], |r| r.get(0))?)
}

fn requires_update(conn: &Connection) -> Result<bool> {
    Ok(conn.query_row("SELECT EXISTS(SELECT 1 FROM site_policy WHERE grayscale=1 OR json_extract(entry,'$.mode')<>'allow'
        OR site_id LIKE 'custom:%')", [], |r| r.get(0))?)
}

fn has_entry_policy(conn: &Connection) -> Result<bool> {
    Ok(conn.query_row("SELECT EXISTS(SELECT 1 FROM site_policy WHERE json_extract(entry,'$.mode')<>'allow')",
        [], |r| r.get(0))?)
}

fn has_block_policy(conn: &Connection) -> Result<bool> {
    Ok(conn.query_row("SELECT EXISTS(SELECT 1 FROM site_policy WHERE json_extract(entry,'$.mode')='block')",
        [], |r| r.get(0))?)
}

fn requires_chromium_block(conn: &Connection, id: &str) -> Result<bool> {
    Ok(conn.query_row("SELECT browser NOT IN ('firefox','zen') AND EXISTS(
        SELECT 1 FROM site_policy WHERE json_extract(entry,'$.mode')='block'
    ) FROM profile WHERE id=?1", [id], |r| r.get(0))?)
}

fn bump(conn: &Connection, site: &str) -> Result<()> {
    conn.execute("UPDATE meta SET revision=revision+1 WHERE singleton=1", [])?;
    conn.execute("UPDATE site_policy SET revision=(SELECT revision FROM meta WHERE singleton=1) WHERE site_id=?1", [site])?;
    Ok(())
}

fn site_exists(conn: &Connection, site: &str) -> Result<bool> {
    Ok(conn.query_row("SELECT EXISTS(SELECT 1 FROM site WHERE id=?1)", [site], |row| row.get(0))?)
}

fn site_policies(conn: &Connection, version: u16) -> Result<Vec<SitePolicy>> {
    let mut statement = conn.prepare("
        SELECT s.id, s.label, p.grayscale, p.entry,
            (SELECT json_group_array(hostname) FROM (SELECT hostname FROM site_origin WHERE site_id=s.id ORDER BY rowid)),
            (SELECT json_group_object(rule_id, enabled) FROM site_rule WHERE site_id=s.id)
        FROM site s JOIN site_policy p ON p.site_id=s.id ORDER BY s.rowid")?;
    let mut rows = statement.query([])?;
    let mut sites = Vec::new();
    while let Some(row) = rows.next()? {
        let json = |index| match row.get_ref(index)? { ValueRef::Text(value) => Ok(value), _ => Err(Error::Database) };
        let rules: std::collections::BTreeMap<String, u8> = serde_json::from_slice(json(5)?).map_err(|_| Error::Database)?;
        let id: String = row.get(0)?;
        let catalog = model::SITES.iter().find(|site| site.id == id);
        let mut validated = std::collections::BTreeMap::new();
        let mut enabled = 0;
        for (key, value) in rules {
            let rule = catalog.and_then(|site| site.rules.iter().find(|rule| rule.id == key)).ok_or(Error::Database)?;
            if value > 1 { return Err(Error::Database); }
            enabled += value as usize;
            if rule.since <= version { validated.insert(key, value == 1); }
        }
        if matches!(id.as_str(), "x" | "reddit" | "facebook") && enabled > 1 { return Err(Error::Database); }
        sites.push(SitePolicy {
            id, label: row.get(1)?, grayscale: row.get(2)?,
            entry: serde_json::from_slice(json(3)?).map_err(|_| Error::Database)?,
            hosts: serde_json::from_slice(json(4)?).map_err(|_| Error::Database)?,
            rules: validated,
        });
    }
    Ok(sites)
}

fn check_session(conn: &Connection, id: &str, session: &str) -> Result<()> {
    let (revoked, active): (bool, bool) = conn.query_row("SELECT p.revoked,
         EXISTS(SELECT 1 FROM profile_runtime r WHERE r.profile_id=p.id AND r.session_id=?2)
         FROM profile p WHERE id=?1", params![id, session], |r| Ok((r.get(0)?, r.get(1)?)))?;
    if revoked { Err(Error::Unpaired) } else if !active { Err(Error::Unauthorized) } else { Ok(()) }
}

fn verify_token(hash: &[u8], token: &str) -> Result<()> {
    if bool::from(hash.ct_eq(Sha256::digest(token).as_slice())) { Ok(()) } else { Err(Error::Unauthorized) }
}

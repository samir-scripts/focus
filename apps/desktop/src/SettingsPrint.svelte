<script lang="ts">
  import './settings-print.css';
  let { title, heading = $bindable() }: { title: string; heading?: HTMLHeadingElement } = $props();
</script>

<h1 class="settings-print" tabindex="-1" bind:this={heading}>{title}</h1>

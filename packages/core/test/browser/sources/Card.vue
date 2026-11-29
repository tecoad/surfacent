<!-- A source the build scans: its prefixed token is written only here, bound as Vue binds a value. -->
<script setup>
const surface = "flat data-[from=vue]:raised";
</script>

<template>
  <article :data-surface="surface"><slot /></article>
</template>

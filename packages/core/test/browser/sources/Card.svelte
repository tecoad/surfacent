<!-- A source the build scans: its prefixed token is written only here, put in the value as Svelte puts code in it. -->
<script>
  const selected = "data-[from=svelte]:raised";
</script>

<article data-surface="flat {selected}"><slot /></article>

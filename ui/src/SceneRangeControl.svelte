<script lang="ts">
  let {
    id,
    label,
    value,
    min,
    max,
    step,
    display,
    oninput,
  }: {
    id: string;
    label: string;
    value: number;
    min: number;
    max: number;
    step: number;
    display: string;
    oninput: (value: number) => void;
  } = $props();
</script>

<div class="control-group">
  <label for={id}>
    <span>{label}</span>
    <output>{display}</output>
  </label>
  <input
    {id}
    type="range"
    {min}
    {max}
    {step}
    {value}
    oninput={(event) => oninput(event.currentTarget.valueAsNumber)}
  />
</div>

// One of the chart page's settings: a label and a select, so a phone opens its own picker and the page
// keeps no button. It sends nothing to the server. The stylesheet styles each by the classes made here
// from its name, such as view-picker, view-picker-label and view-select.
export function SettingPicker<T extends string | number>({
  name,
  label,
  choices,
  value,
  onPick,
}: {
  name: string;
  label: string;
  choices: readonly { value: T; label: string }[];
  value: T;
  onPick(value: T): void;
}) {
  return (
    <label className={`${name}-picker`}>
      <span className={`${name}-picker-label`}>{label}</span>
      <select
        className={`${name}-select`}
        value={value}
        onChange={(event) => {
          const picked = choices.find((choice) => String(choice.value) === event.target.value);
          if (picked) onPick(picked.value);
        }}
      >
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
    </label>
  );
}

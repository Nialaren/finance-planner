type Props = {
  label: string;
  name: string;
  defaultValue?: string;
  placeholder?: string;
};

const CurrencyField: React.FC<Props> = ({
  label,
  name,
  defaultValue,
  placeholder,
}) => {
  return (
    <label>
      {label}
      <input
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        pattern="[A-Za-z]{3}"
        maxLength={3}
        required
      />
    </label>
  );
};

export default CurrencyField;

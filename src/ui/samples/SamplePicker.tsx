import { texts, useLanguage, useTexts } from '../language/language';
import { ownId, type Programs } from './programs';
import { SAMPLES } from './samples';

const TEXTS = texts(
  { label: 'Program', samples: 'Namoone', own: 'Aap ka code', ownName: 'Aap ka program' },
  { label: 'Program', samples: 'Samples', own: 'Your code', ownName: 'Your program' },
);

interface Props {
  programs: Programs;
  onPick: (id: string) => void;
}

export function SamplePicker({ programs: { current, own }, onPick }: Props) {
  const t = useTexts(TEXTS);
  const language = useLanguage();
  return (
    <label className="choice">
      {t.label}
      <select value={current} onChange={(event) => onPick(event.target.value)}>
        <optgroup label={t.samples}>
          {SAMPLES.map(({ id, name }) => (
            <option key={id} value={id}>
              {name[language]}
            </option>
          ))}
        </optgroup>
        {own.length > 0 && (
          <optgroup label={t.own}>
            {own.map((_source, index) => (
              <option key={index} value={ownId(index)}>
                {t.ownName} {index + 1}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </label>
  );
}

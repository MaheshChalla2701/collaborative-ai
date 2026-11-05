import { setTheme, useTheme } from '../theme';
import Icon from './Icon';

export default function ThemeControl() {
  const theme = useTheme();
  return (
    <div className="theme-control" role="group" aria-label="Appearance">
      {['light', 'dark', 'system'].map((value, index) => (
        <button key={value} type="button" aria-pressed={theme === value} onClick={() => setTheme(value)} title={`${value[0].toUpperCase() + value.slice(1)} theme`}>
          <Icon name={['sun', 'moon', 'monitor'][index]} size={15} />
          <span>{value[0].toUpperCase() + value.slice(1)}</span>
        </button>
      ))}
    </div>
  );
}

import { createContext, useContext } from 'react';
import type { Country } from './lib/countries';
import type { Text } from './lib/text';
import type { Settings } from './lib/types';

interface AppContext {
  t: Text;
  settings: Settings;
  country: Country;
  change(patch: Partial<Settings>): void;
}
export const Context = createContext<AppContext | null>(null);
export const useApp = () => useContext(Context)!;

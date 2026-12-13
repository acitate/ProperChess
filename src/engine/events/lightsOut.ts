import { EVENT_NAMES } from '../../shared/events';
import { addModifier } from '../modifiers';
import type { EventDef } from './types';

export const lightsOut: EventDef = {
  id: 'lightsOut',
  steps: [],
  gate: (s) => s.fullmoveNumber >= 5,
  inputs: () => [[]],
  apply(s) {
    addModifier(s, 'outage');
  },
  label: () => EVENT_NAMES.lightsOut,
  clips: () => ['lights_1', 'lights_2'],
  highlight: () => [],
  // The troller's screen does not change; only the victim's goes dark.
  cutscene: (_s, _input, viewer, clips) => ({
    eventId: 'lightsOut',
    params: { dark: viewer === 'w' },
    clips,
  }),
};

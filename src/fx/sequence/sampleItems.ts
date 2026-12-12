// src/fx/sequence/sampleItems.ts — Preview-only caller data; sequence engines consume supplied items.
import type {SequenceItem} from '../core/types';

export const SAMPLE_SEQUENCE_ITEMS: readonly SequenceItem[] = [
  {id: 'stop-01', kind: 'date', title: '1977', detail: 'Launch year', color: '#ef4444'},
  {id: 'stop-02', kind: 'text', title: 'Voyager 1', detail: 'A bold beginning', color: '#f97316'},
  {id: 'stop-03', kind: 'number', title: '24,000,000 km', detail: 'First milestone', value: 24000000, color: '#f59e0b'},
  {id: 'stop-04', kind: 'text', title: 'भारत की अंतरिक्ष यात्रा', detail: 'A journey of discovery', color: '#84cc16'},
  {id: 'stop-05', kind: 'photo', title: 'Blue horizon', detail: 'A new perspective', color: '#22c55e'},
  {id: 'stop-06', kind: 'date', title: '1980', detail: 'A signal received', color: '#14b8a6'},
  {id: 'stop-07', kind: 'number', title: '1,000 days', detail: 'Time in motion', value: 1000, color: '#06b6d4'},
  {id: 'stop-08', kind: 'photo', title: 'Deep space', detail: 'Past the outer planets', color: '#0ea5e9'},
  {id: 'stop-09', kind: 'text', title: 'Golden record', detail: 'Sounds from Earth', color: '#3b82f6'},
  {id: 'stop-10', kind: 'date', title: '1990', detail: 'A distant portrait', color: '#6366f1'},
  {id: 'stop-11', kind: 'number', title: '6 billion km', detail: 'A record distance', value: 6000000000, color: '#8b5cf6'},
  {id: 'stop-12', kind: 'photo', title: 'Pale blue dot', detail: 'Home, seen from afar', color: '#a855f7'},
  {id: 'stop-13', kind: 'text', title: 'Interstellar space', detail: 'Beyond the heliosphere', color: '#d946ef'},
  {id: 'stop-14', kind: 'date', title: '2012', detail: 'A boundary crossed', color: '#ec4899'},
  {id: 'stop-15', kind: 'number', title: 'One message', detail: 'Still travelling outward', value: 1, color: '#f43f5e'},
  {id: 'stop-16', kind: 'photo', title: 'The next horizon', detail: 'The road continues', color: '#fb7185'},
];

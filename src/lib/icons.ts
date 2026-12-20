export const GOAL_ICONS = [
  { id: 'icon:cpu', label: 'GPU / PC' },
  { id: 'icon:laptop', label: 'Laptop' },
  { id: 'icon:smartphone', label: 'Phone' },
  { id: 'icon:keyboard', label: 'Keyboard' },
  { id: 'icon:headphones', label: 'Audio' },
  { id: 'icon:gamepad', label: 'Gaming' },
  { id: 'icon:camera', label: 'Camera' },
  { id: 'icon:watch', label: 'Watch' },
  { id: 'icon:bike', label: 'Bike' },
  { id: 'icon:gift', label: 'Gift' }
] as const;

export type GoalIconId = (typeof GOAL_ICONS)[number]['id'];

const ICON_ID_SET = new Set<string>(GOAL_ICONS.map((i) => i.id));

export function isGoalIconId(value: string | null | undefined): value is GoalIconId {
  return typeof value === 'string' && ICON_ID_SET.has(value);
}

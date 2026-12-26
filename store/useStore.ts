import { create } from 'zustand';

export interface Log {
  id: string;
  category: 'voice' | 'system' | 'security';
  message: string;
}

export const useStore = create<{
  logs: Log[];
  frozen: Log[] | null;
}>(() => ({
  logs: [],
  frozen: null,
}));

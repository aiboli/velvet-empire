import { RUBY_BEATS } from '../config/ruby';
import type { ChatId, GameState, HomeState } from './types';

/**
 * The people who text you as themselves: your wife (state.home) and Ruby (state.chats.ruby). Each has
 * a thread of their own; sim/home.ts runs them all the same way. Beat ids are unique across chats.
 */
export const CHAT_IDS: readonly ChatId[] = ['wife', 'ruby'];

const RUBY_IDS = new Set(RUBY_BEATS.map((b) => b.id));

/** Whose beat this is. */
export const chatOfBeat = (id: string): ChatId => (RUBY_IDS.has(id) ? 'ruby' : 'wife');

export const chatState = (s: GameState, who: ChatId): HomeState | undefined => (who === 'wife' ? s.home : s.chats?.[who]);

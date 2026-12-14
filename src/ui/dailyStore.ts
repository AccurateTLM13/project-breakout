import { DAILY_KEY, readDaily, type DailyState } from '../sim/daily'

/** The only DOM/storage edge for Daily Breakout. Simulation stays portable. */
export function loadDaily(): DailyState {
  try {
    return readDaily(localStorage.getItem(DAILY_KEY))
  } catch {
    return readDaily(null)
  }
}
export function saveDaily(state: DailyState) {
  try {
    localStorage.setItem(DAILY_KEY, JSON.stringify(state))
  } catch {
    /* private windows may refuse storage; today's result simply won't persist */
  }
}

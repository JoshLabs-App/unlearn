import { triggerHaptic } from '../bridge/native';

export const hapticSuccess = () => triggerHaptic('success');
export const hapticError = () => triggerHaptic('error');
export const hapticLight = () => triggerHaptic('light');
export const hapticSelection = () => triggerHaptic('selection');

import { NonMotorPolicyRegister } from '../models/NonMotorPolicyRegister.js';
import { PolicyRegister } from '../models/PolicyRegister.js';
import { escapeRegex } from '../utils/sanitize.js';

type DebitNoteSource = 'register' | 'non-motor';

export async function debitNoteTaken(number: string, exclude?: { id?: string; source?: DebitNoteSource }) {
  const trimmed = number.trim();
  if (!trimmed) return false;
  const pattern = new RegExp(`^${escapeRegex(trimmed)}$`, 'i');
  const [motor, nonMotor] = await Promise.all([
    PolicyRegister.findOne({ debitNoteNo: pattern }).select('_id'),
    NonMotorPolicyRegister.findOne({ debitNoteNo: pattern }).select('_id'),
  ]);
  const other = (id: unknown, source: DebitNoteSource) => {
    if (!id) return false;
    return !(exclude?.id && String(id) === exclude.id && (exclude.source || 'register') === source);
  };
  return other(motor?._id, 'register') || other(nonMotor?._id, 'non-motor');
}

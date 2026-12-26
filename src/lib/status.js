export const STATUSES = [
  { key: 'draft',     label: 'Draft',     badge: 'bg-slate-100 text-slate-700 ring-slate-200',   dot: 'bg-slate-400' },
  { key: 'pending',   label: 'Pending',   badge: 'bg-amber-50 text-amber-700 ring-amber-200',    dot: 'bg-amber-500' },
  { key: 'approved',  label: 'Approved',  badge: 'bg-blue-50 text-blue-700 ring-blue-200',       dot: 'bg-blue-500' },
  { key: 'disbursed', label: 'Disbursed', badge: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500' },
  { key: 'completed', label: 'Completed', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  { key: 'rejected',  label: 'Rejected',  badge: 'bg-red-50 text-red-700 ring-red-200',          dot: 'bg-red-500' },
]

export const statusMeta = (key) =>
  STATUSES.find((s) => s.key === key) ?? { key, label: key, badge: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400' }

export const DOC_LABELS = {
  cnic_front: 'CNIC Front',
  cnic_back: 'CNIC Back',
  selfie: 'Selfie / Photo',
  salary_slip: 'Salary Slip',
  bank_statement: 'Bank Statement',
  utility_bill: 'Utility Bill',
  other: 'Other',
}

export const REJECT_REASONS = [
  'CNIC picture is not clear',
  'CNIC back side is missing',
  'Bank statement is missing',
  'Income proof is required',
  'Information does not match the documents',
  'Selfie is not clear',
]

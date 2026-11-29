import React from 'react';
import { CheckCircle2, Clock, AlertTriangle, XCircle, ShieldAlert } from 'lucide-react';
import { CLASSIFICATION_LABELS, STATUS_LABELS } from '../../data/mockData';
import { CaseClassification, ReferralDirection, ReferralStatus } from '../../types/rbac';

export const StatusLabel: React.FC<{ status: ReferralStatus }> = ({ status }) => {
  const info = STATUS_LABELS[status] ?? { label: status, tone: 'slate' };

  const toneClass =
    info.tone === 'emerald'
      ? 'text-emerald-700'
      : info.tone === 'teal'
      ? 'text-teal-700'
      : info.tone === 'amber'
      ? 'text-amber-700'
      : info.tone === 'crimson'
      ? 'text-red-700'
      : 'text-slate-600';

  const Icon =
    info.tone === 'emerald'
      ? CheckCircle2
      : info.tone === 'crimson'
      ? XCircle
      : info.tone === 'amber'
      ? Clock
      : AlertTriangle;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${toneClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{info.label}</span>
    </span>
  );
};

export const ClassificationText: React.FC<{ classification: CaseClassification }> = ({
  classification,
}) => {
  const label = CLASSIFICATION_LABELS[classification] ?? classification;
  const color =
    classification === 'life_saving'
      ? 'text-red-700 font-semibold'
      : classification === 'emergency'
      ? 'text-amber-700 font-semibold'
      : classification === 'service_purchase'
      ? 'text-teal-700 font-medium'
      : 'text-slate-700';

  return (
    <span className={`inline-flex items-center gap-1 text-xs whitespace-nowrap ${color}`}>
      {classification === 'life_saving' && <ShieldAlert className="w-3.5 h-3.5 shrink-0" />}
      <span>{label}</span>
    </span>
  );
};

export const DirectionText: React.FC<{ direction: ReferralDirection }> = ({ direction }) => {
  return (
    <span
      className={`text-xs font-medium whitespace-nowrap ${
        direction === 'outbound' ? 'text-teal-800' : 'text-slate-700'
      }`}
    >
      {direction === 'outbound' ? 'صادر' : 'وارد'}
    </span>
  );
};

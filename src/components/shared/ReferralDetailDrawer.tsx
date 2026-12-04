import React, { useEffect, useState } from 'react';
import {
  X,
  Building2,
  FileText,
  BedDouble,
  ShieldCheck,
  Clock,
  MessageSquareLock,
  Paperclip,
  Send,
  Download,
  Printer,
  Lock,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  ReferralAttachmentItem,
  ReferralCase,
  ReferralChatMessage,
} from '../../types/rbac';
import { ClassificationText, DirectionText, StatusLabel } from './StatusText';

interface ReferralDetailDrawerProps {
  referral: ReferralCase | null;
  onClose: () => void;
  initialTab?: DrawerTab;
}

export type DrawerTab = 'details' | 'comms' | 'medical-report';

export const ReferralDetailDrawer: React.FC<ReferralDetailDrawerProps> = ({
  referral,
  onClose,
  initialTab = 'details',
}) => {
  const {
    state,
    activeRole,
    fetchReferralComms,
    sendReferralMessage,
    uploadReferralAttachment,
    downloadAttachment,
  } = useApp();

  const [activeTab, setActiveTab] = useState<DrawerTab>(initialTab);
  const [commsAllowed, setCommsAllowed] = useState<boolean>(true);
  const [commsLoading, setCommsLoading] = useState<boolean>(false);
  const [messages, setMessages] = useState<ReferralChatMessage[]>([]);
  const [attachments, setAttachments] = useState<ReferralAttachmentItem[]>([]);
  const [msgDraft, setMsgDraft] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, referral?.id]);

  useEffect(() => {
    if (!referral || activeTab !== 'comms') return;
    let cancelled = false;
    setCommsLoading(true);
    fetchReferralComms(referral.id).then((res) => {
      if (cancelled) return;
      setCommsAllowed(res.allowed);
      setMessages(res.messages);
      setAttachments(res.attachments);
      setCommsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [referral, activeTab, activeRole.id, fetchReferralComms]);

  if (!referral) return null;

  const isInsuranceStrict = activeRole.id === 'insurance';

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgDraft.trim() || sendingMsg) return;
    setSendingMsg(true);
    const created = await sendReferralMessage(referral.id, msgDraft.trim());
    if (created) {
      setMessages((prev) => [...prev, created]);
      setMsgDraft('');
    }
    setSendingMsg(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingFile(true);
    setUploadNotice(null);
    const res = await uploadReferralAttachment(referral.id, file);
    if (res.ok && res.attachment) {
      setAttachments((prev) => [...prev, res.attachment!]);
      setUploadNotice(`تم رفع المرفق الطبي (${res.attachment.fileName}) وحفظه في سجل الإحالة.`);
    } else if (res.error) {
      setUploadNotice(res.error);
    }
    setUploadingFile(false);
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} بايت`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} كيلوبايت`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} ميجابايت`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 print:static print:bg-transparent print:block"
      role="dialog"
      aria-modal="true"
      aria-label={`تفاصيل الإحالة ${referral.id}`}
    >
      <div className="w-full max-w-2xl bg-white h-full border-r border-slate-200 flex flex-col overflow-hidden print:max-w-none print:border-0 print:h-auto print:overflow-visible">
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 print:hidden">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {referral.id}
              </span>
              <span aria-hidden="true">·</span>
              <DirectionText direction={referral.direction} />
              <span aria-hidden="true">·</span>
              <ClassificationText classification={referral.classification} />
            </div>
            <h2 className="text-lg font-semibold text-slate-900 mt-1">
              {referral.patientName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
            aria-label="إغلاق التفاصيل"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Sub-Tabs */}
        <div className="px-6 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              activeTab === 'details'
                ? 'bg-teal-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>التفاصيل والسجل</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('comms')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              activeTab === 'comms'
                ? 'bg-teal-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <MessageSquareLock className="w-3.5 h-3.5" />
            <span>المحادثة المقيّدة والمرفقات</span>
          </button>

          {!isInsuranceStrict && (
            <button
              type="button"
              onClick={() => setActiveTab('medical-report')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activeTab === 'medical-report'
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>نموذج الطباعة</span>
            </button>
          )}
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 print:p-0 print:overflow-visible">
          {activeTab === 'details' && (
            <>
              {/* Status & Ministerial Number */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
                <div>
                  <div className="text-xs text-slate-500 mb-1">الحالة الحالية</div>
                  <StatusLabel status={referral.status} />
                </div>
                <div className="text-left">
                  <div className="text-xs text-slate-500 mb-1">الرقم الوزاري</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                    {referral.ministerialNumber ?? 'لم يصدر بعد'}
                  </div>
                </div>
              </div>

              {/* Patient & Facility Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-5 border-b border-slate-200 text-sm">
                <div>
                  <div className="text-xs text-slate-500">رقم الهوية / الإقامة</div>
                  <div className="font-mono tabular-nums text-slate-900 mt-0.5">
                    {referral.nationalId}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">رقم الملف (MRN)</div>
                  <div className="font-mono tabular-nums text-slate-900 mt-0.5">
                    {referral.mrn}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">أهلية المريض</div>
                  <div className="text-slate-900 mt-0.5">
                    {referral.patientEligibility === 'eligible'
                      ? 'مؤهل'
                      : referral.patientEligibility === 'visitor'
                      ? 'غير مؤهل (زائر)'
                      : 'غير مؤهل (مجهول الهوية)'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">التخصص المطلوب</div>
                  <div className="text-slate-900 mt-0.5">{referral.specialty}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">الجهة المرسلة</div>
                  <div className="text-slate-900 mt-0.5">{referral.sourceHospital}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">الجهة المستقبلة</div>
                  <div className="text-slate-900 mt-0.5">{referral.targetHospital}</div>
                </div>
                {referral.assignedPhysicianName && (
                  <div>
                    <div className="text-xs text-slate-500">الطبيب المعين</div>
                    <div className="text-slate-900 mt-0.5">
                      {referral.assignedPhysicianName}
                    </div>
                  </div>
                )}
                {referral.basicInsurance && (
                  <div className="col-span-2">
                    <div className="text-xs text-slate-500">التأمين الأساسي للزائر</div>
                    <div className="text-slate-900 mt-0.5 font-mono text-xs tabular-nums">
                      {referral.basicInsurance.providerName} ·{' '}
                      {referral.basicInsurance.policyNumber} · انتهاء:{' '}
                      {referral.basicInsurance.expiryDate}
                    </div>
                  </div>
                )}
              </div>

              {/* Clinical Summary */}
              <div className="space-y-3 pb-5 border-b border-slate-200">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <FileText className="w-4 h-4 text-teal-700" />
                  <span>التشخيص والملخص السريري</span>
                </div>
                <div className="text-sm font-medium text-slate-900">
                  {referral.diagnosis}
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {referral.clinicalSummary}
                </p>
                <div className="text-xs font-mono tabular-nums text-slate-600 pt-1">
                  العلامات الحيوية: {referral.vitals}
                </div>
                {referral.hisNotes && !isInsuranceStrict && (
                  <div className="text-xs text-teal-800 bg-teal-50/70 border border-teal-200 rounded-md p-3">
                    بيانات HIS: {referral.hisNotes}
                  </div>
                )}
              </div>

              {/* Bed / Insurance Status */}
              {(referral.assignedBedId ||
                referral.noBedReason ||
                referral.insuranceCoding) && (
                <div className="space-y-3 pb-5 border-b border-slate-200">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <BedDouble className="w-4 h-4 text-teal-700" />
                    <span>الأسرّة والتغطية التأمينية</span>
                  </div>
                  {referral.assignedBedId && (
                    <div className="text-sm text-emerald-800 bg-emerald-50/70 border border-emerald-200 rounded-md p-3">
                      تم تسكين المريض في{' '}
                      <span className="font-semibold">{referral.assignedWard}</span> ·
                      السرير رقم{' '}
                      <span className="font-mono font-semibold">
                        {state.beds.find((b) => b.id === referral.assignedBedId)
                          ?.bedNumber ?? referral.assignedBedId}
                      </span>
                    </div>
                  )}
                  {referral.noBedReason && (
                    <div className="text-sm text-amber-800 bg-amber-50/70 border border-amber-200 rounded-md p-3">
                      ملاحظة إدارة الأسرّة: {referral.noBedReason}
                    </div>
                  )}
                  {referral.insuranceCoding && (
                    <div className="border border-slate-200 rounded-md p-3 space-y-2 text-sm">
                      <div className="flex items-center gap-2 font-medium text-slate-900">
                        <ShieldCheck className="w-4 h-4 text-teal-700" />
                        <span>بيانات التأمين والترميز (DRG / ICD)</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-slate-500">DRG: </span>
                          <span className="font-mono font-semibold text-slate-900">
                            {referral.insuranceCoding.drgCode}
                          </span>{' '}
                          — {referral.insuranceCoding.drgDescription}
                        </div>
                        <div>
                          <span className="text-slate-500">كود التأمين: </span>
                          <span className="font-mono font-semibold text-slate-900">
                            {referral.insuranceCoding.insuranceCode}
                          </span>{' '}
                          ({referral.insuranceCoding.insuranceProvider})
                        </div>
                        <div className="sm:col-span-2">
                          <span className="text-slate-500">رموز ICD: </span>
                          <span className="font-mono text-slate-900">
                            {referral.insuranceCoding.icdCodes.join(' · ')}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Service Purchase & Medical Response */}
              {!isInsuranceStrict && referral.servicePurchase?.isServicePurchase && (
                <div className="space-y-2 pb-5 border-b border-slate-200 text-sm">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <Building2 className="w-4 h-4 text-teal-700" />
                    <span>بيانات شراء الخدمة الطبية</span>
                  </div>
                  <div className="text-xs text-slate-600">
                    كود الخدمة:{' '}
                    <span className="font-mono font-medium text-slate-900">
                      {referral.servicePurchase.serviceCode}
                    </span>{' '}
                    · مقدم الخدمة: {referral.servicePurchase.preferredProvider}
                    {referral.servicePurchase.estimatedDays !== undefined && (
                      <>
                        {' '}· المدة المقدرة:{' '}
                        <span className="tabular-nums">{referral.servicePurchase.estimatedDays}</span>{' '}
                        أيام
                      </>
                    )}
                  </div>
                  <div className="text-sm text-slate-800">
                    {referral.servicePurchase.serviceDescription}
                  </div>
                  <div className="text-xs text-slate-600">
                    المسوغ الطبي: {referral.servicePurchase.medicalJustification}
                  </div>
                </div>
              )}

              {!isInsuranceStrict && referral.medicalResponse && (
                <div className="space-y-2 pb-5 border-b border-slate-200 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900">
                      الرد الطبي
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('medical-report')}
                      className="text-xs font-medium text-teal-700 hover:underline"
                    >
                      عرض وطباعة التقرير
                    </button>
                  </div>
                  <div className="text-xs text-slate-500">
                    {referral.medicalResponse.templateTitle} · بواسطة{' '}
                    {referral.medicalResponse.respondedBy}
                  </div>
                  <p className="text-sm text-slate-700">
                    {referral.medicalResponse.clinicalNotes}
                  </p>
                </div>
              )}

              {/* Timeline */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Clock className="w-4 h-4 text-slate-500" />
                  <span>سجل تتبع الإحالة</span>
                </div>
                <div className="space-y-3 border-r border-slate-200 pr-4 mr-1.5">
                  {referral.timeline.map((event) => (
                    <div key={event.id} className="relative text-xs">
                      <div className="flex items-center gap-2 text-slate-500">
                        <span className="font-mono tabular-nums">{event.timestamp}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-800">
                          {event.actorName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{state.roles[event.actorRole]?.nameAr}</span>
                      </div>
                      <div className="text-sm text-slate-900 mt-0.5">{event.action}</div>
                      {event.details && (
                        <div className="text-xs text-slate-600 mt-0.5">{event.details}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Tab 2: Restricted Chat & Medical Attachments */}
          {activeTab === 'comms' && (
            <div className="space-y-6">
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 text-xs text-slate-700 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-slate-900">
                    قناة تواصل مقيّدة بالمعاملة ({referral.id} · {referral.specialty}):{' '}
                  </span>
                  <span>
                    يقتصر الوصول لهذه المحادثة والمرفقات على الأطراف المرتبطة بالإحالة
                    والتخصص فقط، وتُمنع القنوات العامة العشوائية حمايةً لخصوصية المريض.
                  </span>
                </div>
              </div>

              {commsLoading ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  جارٍ التحقق من صلاحية القناة وتحميل المراسلات والمرفقات...
                </div>
              ) : !commsAllowed ? (
                <div className="bg-amber-50 border border-amber-200 rounded-md p-6 text-center space-y-2">
                  <Lock className="w-6 h-6 text-amber-700 mx-auto" />
                  <div className="text-sm font-semibold text-amber-900">
                    قناة مقيّدة — غير مصرح لك بالاطلاع على مراسلات هذه الإحالة
                  </div>
                  <p className="text-xs text-amber-800">
                    هذه الإحالة تخص تخصص ({referral.specialty}) وأطرافها المعينين فقط.
                  </p>
                </div>
              ) : (
                <>
                  {/* Medical Attachments Section */}
                  <div className="border border-slate-200 rounded-lg p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Paperclip className="w-4 h-4 text-teal-700" />
                        <span>المرفقات والتقارير الطبية ({attachments.length})</span>
                      </div>

                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer transition-colors">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingFile ? 'جارٍ الرفع...' : 'رفع مرفق طبي'}</span>
                        <input
                          type="file"
                          accept=".pdf,image/png,image/jpeg,image/webp,.txt"
                          onChange={handleFileChange}
                          disabled={uploadingFile}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    {uploadNotice && (
                      <div className="text-xs bg-teal-50 border border-teal-200 text-teal-900 rounded-md px-3 py-2">
                        {uploadNotice}
                      </div>
                    )}

                    {attachments.length === 0 ? (
                      <div className="text-xs text-slate-500 py-3">
                        لا توجد مرفقات طبية مرفوعة لهذه الإحالة حتى الآن (يدعم PDF والصور
                        الطبية حتى 5 ميجابايت).
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                        {attachments.map((att) => (
                          <div
                            key={att.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate">
                                {att.fileName}
                              </div>
                              <div className="text-slate-500 mt-0.5">
                                {att.uploadedBy} · {state.roles[att.uploadedRole]?.nameAr} ·{' '}
                                <span className="font-mono tabular-nums">
                                  {formatBytes(att.fileSizeBytes)}
                                </span>{' '}
                                ·{' '}
                                <span className="font-mono tabular-nums">
                                  {att.createdAtText}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => downloadAttachment(att.id, att.fileName)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-700 border border-teal-200 hover:bg-teal-50 rounded shrink-0"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>تنزيل</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Restricted Referral Chat Thread */}
                  <div className="border border-slate-200 rounded-lg overflow-hidden flex flex-col">
                    <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800">
                      سجل المحادثة المقيّدة بين الأطراف المرتبطة ({messages.length})
                    </div>
                    <div className="p-4 space-y-3 max-h-72 overflow-y-auto bg-white">
                      {messages.length === 0 ? (
                        <div className="text-xs text-slate-500 text-center py-6">
                          لا توجد رسائل مسجلة بعد. ابدأ بالتواصل المباشر مع الفريق المعني
                          بهذه الإحالة.
                        </div>
                      ) : (
                        messages.map((m) => (
                          <div
                            key={m.id}
                            className="border border-slate-200 rounded-md p-3 space-y-1 bg-slate-50/50"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                              <span className="font-semibold text-slate-900">
                                {m.senderName} · {state.roles[m.senderRole]?.nameAr}
                              </span>
                              <span className="font-mono tabular-nums">
                                {m.createdAtText}
                              </span>
                            </div>
                            <p className="text-sm text-slate-800 leading-relaxed">
                              {m.messageText}
                            </p>
                          </div>
                        ))
                      )}
                    </div>

                    <form
                      onSubmit={handleSendMessage}
                      className="p-3 border-t border-slate-200 bg-slate-50 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={msgDraft}
                        onChange={(e) => setMsgDraft(e.target.value)}
                        placeholder="اكتب رسالة موجهة لفريق الإحالة والتخصص فقط..."
                        className="flex-1 text-sm border border-slate-200 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-teal-700"
                      />
                      <button
                        type="submit"
                        disabled={sendingMsg || !msgDraft.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>إرسال</span>
                      </button>
                    </form>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Tab 3: Medical Report */}
          {activeTab === 'medical-report' && !isInsuranceStrict && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 print:hidden">
                <div className="text-xs text-slate-600">
                  نموذج الرد والتقرير الطبي للإحالات
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة / حفظ كملف PDF</span>
                </button>
              </div>

              <div className="mcr-print-sheet border border-slate-300 rounded-lg p-6 bg-white space-y-5 text-sm print:border-slate-400">
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <div className="text-xs text-slate-500">
                      {state.settings.hospitalName}
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                      تقرير الرد الطبي ونموذج الإحالة المعتمد
                    </h3>
                    <div className="text-xs text-slate-600 mt-1">
                      الاتجاه:{' '}
                      {referral.direction === 'outbound' ? 'إحالة صادرة' : 'إحالة واردة'}{' '}
                      · التخصص: {referral.specialty}
                    </div>
                  </div>
                  <div className="text-left space-y-1">
                    <div className="font-mono text-xs font-bold text-slate-900 border border-slate-300 px-2.5 py-1 rounded">
                      تقرير طبي
                    </div>
                    <div className="font-mono tabular-nums text-xs text-slate-600">
                      {referral.id}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs border-b border-slate-200 pb-4">
                  <div>
                    <span className="text-slate-500 block">اسم المريض</span>
                    <span className="font-semibold text-slate-900">
                      {referral.patientName}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">رقم الهوية / الإقامة</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {referral.nationalId}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">رقم الملف الطبي (MRN)</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {referral.mrn}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">العمر والجنس</span>
                    <span className="text-slate-900">
                      {referral.age} سنة · {referral.gender}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">الرقم الوزاري</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {referral.ministerialNumber ?? 'قيد الإصدار'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">نوع السرير المطلوب</span>
                    <span className="text-slate-900">
                      {referral.requiredBedCategory ?? 'عادي'} · {referral.requiredBedType}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">المنشأة المرسلة</span>
                    <span className="text-slate-900">{referral.sourceHospital}</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 block">المنشأة المستقبلة</span>
                    <span className="text-slate-900">{referral.targetHospital}</span>
                  </div>
                </div>

                <div className="space-y-2 border-b border-slate-200 pb-4">
                  <div className="text-xs font-semibold text-slate-500">
                    التشخيص والحالة السريرية
                  </div>
                  <div className="font-semibold text-slate-900">{referral.diagnosis}</div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {referral.clinicalSummary}
                  </p>
                  <div className="text-xs font-mono tabular-nums text-slate-600">
                    العلامات الحيوية: {referral.vitals}
                  </div>
                </div>

                <div className="space-y-2 border-b border-slate-200 pb-4">
                  <div className="text-xs font-semibold text-slate-500">
                    الرد السريري المعتمد ({referral.medicalResponse?.templateTitle ?? 'قيد التقييم الطبي'})
                  </div>
                  {referral.medicalResponse ? (
                    <>
                      <div className="text-sm font-semibold text-teal-800">
                        القرار:{' '}
                        {referral.medicalResponse.decision === 'accepted'
                          ? 'قبول مباشر'
                          : referral.medicalResponse.decision === 'accepted_with_notes'
                          ? 'قبول مشروط / بملاحظات سريرية'
                          : referral.medicalResponse.decision === 'more_info_needed'
                          ? 'طلب استكمال نواقص وفحوصات'
                          : 'اعتذار / عدم توفر الإمكانية السريرية'}
                      </div>
                      <p className="text-xs text-slate-800 leading-relaxed">
                        {referral.medicalResponse.clinicalNotes}
                      </p>
                      <div className="text-xs text-slate-500">
                        الطبيب المختص: {referral.medicalResponse.respondedBy} · وقت
                        الاعتماد:{' '}
                        <span className="font-mono tabular-nums">
                          {referral.medicalResponse.respondedAt}
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-600">
                      {referral.servicePurchase?.isServicePurchase
                        ? `نموذج شراء خدمة معتمد (${referral.servicePurchase.serviceCode}): ${referral.servicePurchase.serviceDescription}`
                        : 'الحالة قيد الاستكمال في مسار العمل ولا يوجد رد نهائي مطبوع بعد.'}
                    </p>
                  )}
                </div>

                {referral.assignedBedId && (
                  <div className="text-xs text-slate-800 border-b border-slate-200 pb-3">
                    تخصيص السرير: <span className="font-semibold">{referral.assignedWard}</span>{' '}
                    · رقم السرير{' '}
                    <span className="font-mono font-semibold">
                      {state.beds.find((b) => b.id === referral.assignedBedId)?.bedNumber ??
                        referral.assignedBedId}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-4 pt-4 text-xs text-slate-600">
                  <div className="border-t border-slate-300 pt-2">
                    اعتماد الطبيب المختص
                    <div className="font-semibold text-slate-900 mt-1">
                      {referral.medicalResponse?.respondedBy ??
                        referral.assignedPhysicianName ??
                        referral.createdBy}
                    </div>
                  </div>
                  <div className="border-t border-slate-300 pt-2">
                    مكتب تنسيق الإحالات
                    <div className="font-semibold text-slate-900 mt-1">
                      الرقم الوزاري: {referral.ministerialNumber ?? '—'}
                    </div>
                  </div>
                  <div className="border-t border-slate-300 pt-2">
                    إدارة الأسرّة والاعتماد
                    <div className="font-semibold text-slate-900 mt-1">
                      تاريخ الطباعة: {new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Riyadh' })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

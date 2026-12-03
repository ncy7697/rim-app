import { useEffect, useState } from 'react'
import { Spinner } from './ui'
import {
  accessLabel,
  formatAccessDate,
  getBillingSettings,
  getClubAccess,
  listClubPayments,
  paymentStatusLabel,
  requestClubPayment,
  type BillingSettings,
  type ClubAccess,
  type ClubPayment,
} from '../clubBilling'

export default function ClubBillingPanel({
  clubId,
  userId,
  canManage,
}: {
  clubId: string
  userId?: string
  canManage: boolean
}) {
  const [access, setAccess] = useState<ClubAccess | null>(null)
  const [settings, setSettings] = useState<BillingSettings | null>(null)
  const [payments, setPayments] = useState<ClubPayment[]>([])
  const [depositor, setDepositor] = useState('')
  const [amount, setAmount] = useState('')
  const [memo, setMemo] = useState('')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const [nextAccess, nextSettings] = await Promise.all([getClubAccess(clubId), getBillingSettings()])
      setAccess(nextAccess)
      setSettings(nextSettings)
      setAmount(String(nextSettings.monthlyFee))
      if (canManage && userId) {
        try {
          setPayments(await listClubPayments(userId, clubId))
        } catch {
          setPayments([])
        }
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [clubId, userId, canManage])

  const submit = async () => {
    if (!userId) return
    setSaving(true)
    setMessage('')
    try {
      await requestClubPayment({
        userId,
        clubId,
        depositorName: depositor,
        amount: Number(amount),
        memo,
      })
      setDepositor('')
      setMemo('')
      setMessage('입금 확인 요청을 보냈습니다. 운영자가 확인하면 이용 기간이 연장됩니다.')
      await load()
    } catch (err: any) {
      setMessage(err.message || '요청에 실패했습니다.')
    } finally {
      setSaving(false)
    }
  }

  if (!canManage) return null
  if (loading || !access || !settings) {
    return (
      <section className="bb-card p-5">
        <Spinner label="이용 기간을 불러오는 중..." />
      </section>
    )
  }

  const isFree = settings.billingMode === 'free' || access.free
  const accountReady = Boolean(settings.bankName && settings.accountNumber && settings.accountHolder)
  const active = access.active || access.unknown || isFree

  return (
    <section className={`bb-card p-5 space-y-3 ${active ? '' : 'border-l-[3px] border-l-brand'}`}>
      <button
        type="button"
        className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
        onClick={() => setOpen((value) => !value)}
      >
        <div className="min-w-0">
          <h3 className="text-[11px] font-semibold tracking-wide text-brand">이용 기간</h3>
          <p className={`text-sm font-semibold mt-1 truncate ${active ? 'text-ink' : 'text-brand'}`}>
            {isFree ? '무료 이용 중' : accessLabel(access)}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={active ? 'bb-chip-success' : 'bb-chip-brand'}>{active ? '이용 가능' : '연장 필요'}</span>
          <span className="text-[11px] font-semibold text-navy">{open ? '접기' : '열기'}</span>
        </div>
      </button>

      {open && (
        <div className="space-y-3 pt-1">
          {isFree ? (
            <>
              <p className="text-xs text-muted leading-relaxed">
                현재 플랫폼이 무료 이용 모드입니다. 월 이용료 입금과 기간 연장이 필요하지 않습니다.
              </p>
              {settings.notice && <p className="text-xs text-muted leading-relaxed whitespace-pre-line">{settings.notice}</p>}
            </>
          ) : (
            <>
              {settings.notice && <p className="text-xs text-muted leading-relaxed whitespace-pre-line">{settings.notice}</p>}
              <div className="rounded-xl bg-canvas border border-line p-3 space-y-1 text-xs">
                <p className="font-semibold text-ink">월 이용료 계좌이체</p>
                {accountReady ? (
                  <>
                    <p>{settings.bankName} {settings.accountNumber}</p>
                    <p>예금주 {settings.accountHolder}</p>
                    <p>금액 {settings.monthlyFee.toLocaleString('ko-KR')}원 / 월</p>
                  </>
                ) : (
                  <p className="text-muted">
                    입금 계좌는 운영자가 관리자 화면의 결제 탭에서 등록합니다. 계좌를 안내받은 뒤 이체했으면 아래 입금자명과 금액을 넣고 확인을 요청할 수 있습니다.
                  </p>
                )}
              </div>
              <label className="block">
                <span className="bb-label">입금자명</span>
                <input className="bb-input" value={depositor} onChange={(e) => setDepositor(e.target.value)} placeholder="통장에 표시된 이름" />
              </label>
              <label className="block">
                <span className="bb-label">입금 금액</span>
                <input className="bb-input" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
              </label>
              <label className="block">
                <span className="bb-label">메모 (선택)</span>
                <input className="bb-input" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="이체 일시 등" />
              </label>
              {message && <p className="bb-banner-info">{message}</p>}
              <button
                type="button"
                className="bb-btn-accent"
                disabled={saving || !depositor.trim() || !Number(amount)}
                onClick={() => void submit()}
              >
                {saving ? '요청 중...' : '이체 후 입금 확인 요청'}
              </button>
              {(!depositor.trim() || !Number(amount)) && (
                <p className="text-[11px] text-muted">입금자명과 금액을 입력하면 버튼이 활성화됩니다.</p>
              )}
              {payments.length > 0 && (
                <ul className="space-y-1.5 pt-1">
                  {payments.map((item) => (
                    <li key={item.id} className="text-[11px] text-muted flex justify-between gap-2">
                      <span>{item.depositorName} · {item.amount.toLocaleString('ko-KR')}원</span>
                      <span>
                        {paymentStatusLabel(item.status)}
                        {item.accessUntilSet ? ` · ${formatAccessDate(item.accessUntilSet)}까지` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}

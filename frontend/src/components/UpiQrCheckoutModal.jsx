import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import { AlertCircle, CheckCircle2, Clock, Lock, QrCode, X } from 'lucide-react';
import { apiFetch } from '../api';

export default function UpiQrCheckoutModal({ open, purpose, referenceId, title, onClose, onSuccess }) {
  const { t } = useTranslation();
  const [order, setOrder] = useState(null);
  const [utr, setUtr] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('PENDING');
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !purpose) return;
    let active = true;
    setOrder(null);
    setUtr('');
    setPaymentStatus('PENDING');
    setError('');
    setLoading(true);
    apiFetch('/api/payments/create-order', {
      method: 'POST',
      body: JSON.stringify({ purpose, referenceId: referenceId || purpose }),
    })
      .then((res) => {
        if (active) setOrder(res);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [open, purpose, referenceId]);

  useEffect(() => {
    if (!open || !order?.orderId) return;
    let active = true;
    const poll = async () => {
      try {
        const res = await apiFetch(`/api/payments/status/${encodeURIComponent(order.orderId)}`);
        if (!active) return;
        setPaymentStatus(res.status || 'PENDING');
        if (res.verified && res.status === 'SUCCESS') {
          onSuccess?.(res);
          onClose?.();
        } else if (res.status === 'FAILED') {
          setError(t('upi.failedErr'));
        }
      } catch {
        // Keep current status on transient poll error
      }
    };
    const timer = setInterval(poll, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [open, order?.orderId, onClose, onSuccess]);

  if (!open) return null;

  const handleVerify = async (e) => {
    e.preventDefault();
    if (!order?.orderId) return;
    setError('');
    setVerifying(true);
    try {
      const res = await apiFetch('/api/payments/verify-qr-demo', {
        method: 'POST',
        body: JSON.stringify({ orderId: order.orderId, utrReference: utr.trim() }),
      });
      if (res.verified) {
        setPaymentStatus('SUCCESS');
        onSuccess?.(res);
        onClose?.();
      }
    } catch (err) {
      setPaymentStatus('FAILED');
      setError(err.message);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div className="glass-panel w-full max-w-md rounded-3xl p-6 text-slate-100 shadow-2xl relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
          <QrCode className="h-4 w-4" />
          <span>{t('upi.header')} ({order?.mode || 'QR_DEMO'})</span>
        </div>
        <h3 className="mt-1 text-lg font-bold text-white">{title || t('upi.defaultTitle')}</h3>

        {loading && (
          <div className="py-12 text-center text-sm text-slate-400">{t('upi.creatingOrder')}</div>
        )}

        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {order && !loading && (
          <form onSubmit={handleVerify} className="mt-4 space-y-4">
            <div className="flex items-center justify-between rounded-2xl bg-slate-900/90 px-4 py-3 border border-slate-800">
              <div>
                <div className="text-xs text-slate-400">{t('upi.orderId')}</div>
                <div className="font-mono text-xs text-slate-200">{order.orderId}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  paymentStatus === 'SUCCESS'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : paymentStatus === 'FAILED'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-amber-500/20 text-amber-300'
                }`}>
                  <Clock className="h-3 w-3" /> {t(`upi.statuses.${paymentStatus}`, paymentStatus)}
                </span>
                <span className="rounded-full bg-emerald-500/20 px-3.5 py-1 text-sm font-extrabold text-emerald-300 border border-emerald-500/30">
                  ₹{order.amountInr}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center rounded-2xl bg-white p-4 text-slate-900 shadow-inner">
              <QRCodeSVG value={order.upiUri} size={184} level="M" includeMargin />
              <div className="mt-2 text-xs font-semibold text-slate-700">
                {t('upi.scanText')}
              </div>
              <div className="text-[11px] font-mono text-slate-500">{order.merchantUpiId}</div>
            </div>

            {order.mode === 'RAZORPAY_LIVE' ? (
              <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 text-xs text-blue-200">
                {t('upi.razorpayWaiting')}
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">{t('upi.utrLabel')}</label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    maxLength={24}
                    value={utr}
                    onChange={(e) => setUtr(e.target.value)}
                    placeholder={t('upi.utrPlaceholder')}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={verifying}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-60"
                >
                  {verifying ? <Lock className="h-4 w-4 animate-pulse" /> : <CheckCircle2 className="h-4 w-4" />}
                  <span>{verifying ? t('upi.verifyingBtn') : t('upi.verifyBtn')}</span>
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

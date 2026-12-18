import 'server-only';

import { createAdminClient } from '@/utils/supabase/admin';
import { TelegramClient } from './telegram-client';
import { getMerchantAccountTelegramLink } from '@/lib/server/account-settings';
import {escapeTelegramText} from '@/lib/payment-public-errors';
import {getWithdrawalUserMessage} from '@/lib/withdrawal-error-message';

export class TelegramNotifierService {
  static async notifyB2BTransferReceived(params: {
    receiverId: string;
    senderBusinessName: string;
    amount: number;
    reference: string;
  }) {
    const telegramAccount = await getMerchantAccountTelegramLink(params.receiverId);

    if (!telegramAccount?.notifications_enabled) {
      return { success: false, reason: 'Telegram account not linked or notifications disabled' };
    }

    const senderName = params.senderBusinessName
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    return TelegramClient.sendMessage(
      telegramAccount.telegram_chat_id,
      `🏦 <b>TRANSFERT B2B REÇU</b>\n\n💰 <b>Montant :</b> <code>${params.amount.toLocaleString('fr-HT')} HTG</code>\n🏢 <b>Expéditeur :</b> ${senderName}\n🆔 <b>Référence :</b> <code>${params.reference}</code>\n\nVotre solde Kobara a été crédité.`,
      {
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [[{ text: 'Ouvrir ce business', callback_data: `business:switch:${params.receiverId}` }]],
        },
      },
    );
  }

  /**
   * Envoie une notification instantanée de paiement reçu au marchand (STRICTEMENT EN MODE LIVE)
   */
  static async notifyPaymentReceived(paymentId: string) {
    const supabase = createAdminClient();

    // 1. Récupérer les détails du paiement
    const { data: payment, error } = await supabase
      .from('payments')
      .select('*, merchants(id, business_name), customers(name, phone, email)')
      .eq('id', paymentId)
      .single();

    if (error || !payment) return { success: false, reason: 'Payment not found' };

    // RÈGLE STRICTE : AUCUNE DONNÉE DE TEST DANS LE BOT TELEGRAM
    if (payment.environment === 'test') {
      return { success: false, reason: 'Test payments are ignored for Telegram notifications' };
    }

    if (payment.status !== 'succeeded') {
      return { success: false, reason: 'Payment status is not succeeded' };
    }

    // 2. Trouver le chat_id Telegram du marchand
    const telegramAccount = await getMerchantAccountTelegramLink(payment.merchant_id);

    if (!telegramAccount || !telegramAccount.notifications_enabled) {
      return { success: false, reason: 'Telegram account not linked or notifications disabled' };
    }

    // 3. Formater la notification de paiement
    const gross = Number(payment.amount || 0);
    const net = Number(payment.net_amount || gross);
    const fee = Number(payment.fee_amount || 0);
    const currency = payment.currency || 'HTG';
    const method = escapeTelegramText(String(payment.payment_method || 'Paiement').toUpperCase());
    const customerInfo = escapeTelegramText(payment.customers?.name || payment.customers?.phone || payment.metadata?.customer_phone || 'Client Kobara');
    const reference = escapeTelegramText(payment.transaction_reference || payment.external_reference || payment.id.substring(0, 8));
    const businessName = String(payment.merchants?.business_name || 'Business Kobara')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const message = `
🟢 <b>NOUVEAU PAIEMENT REÇU (LIVE) !</b>

<b>Business :</b> ${businessName}

💰 <b>Montant :</b> <code>${gross.toLocaleString('fr-HT')} ${currency}</code>
💵 <b>Net crédité :</b> <code>${net.toLocaleString('fr-HT')} ${currency}</code> ${fee > 0 ? `<i>(Frais : ${fee.toLocaleString('fr-HT')} ${currency})</i>` : ''}
📱 <b>Client :</b> ${customerInfo}
💳 <b>Méthode :</b> ${method}
🆔 <b>Référence :</b> <code>${reference}</code>
📅 <b>Date :</b> ${new Date(payment.created_at).toLocaleString('fr-HT')}

Votre solde disponible réel a été mis à jour.
    `.trim();

    return await TelegramClient.sendMessage(telegramAccount.telegram_chat_id, message, {
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [{ text: 'Ouvrir ce business', callback_data: `business:switch:${payment.merchant_id}` }],
        ],
      },
    });
  }

  /**
   * Notifie le marchand du changement de statut d'un retrait (STRICTEMENT EN MODE LIVE)
   */
  static async notifyWithdrawalStatus(withdrawalId: string) {
    const supabase = createAdminClient();

    const { data: withdrawal } = await supabase
      .from('withdrawals')
      .select('*')
      .eq('id', withdrawalId)
      .single();

    if (!withdrawal || withdrawal.environment === 'test') return { success: false };

    const telegramAccount = await getMerchantAccountTelegramLink(withdrawal.merchant_id);

    if (!telegramAccount || !telegramAccount.notifications_enabled) return { success: false };

    const amount = Number(withdrawal.amount || 0);
    const isCompleted = withdrawal.status === 'completed';
    const isFailed = withdrawal.status === 'failed';

    const icon = isCompleted ? '✅' : isFailed ? '❌' : '⏳';
    const title = isCompleted
      ? 'Retrait Validé et Payé'
      : isFailed
      ? 'Échec du Retrait'
      : 'Retrait en Cours';

    const message = `
${icon} <b>${title.toUpperCase()} (LIVE)</b>

💰 <b>Montant :</b> <code>${amount.toLocaleString('fr-HT')} HTG</code>
📱 <b>Méthode / Destinataire :</b> ${escapeTelegramText(withdrawal.method)} (${escapeTelegramText(withdrawal.receiver || 'Compte')})
🆔 <b>Statut :</b> <code>${escapeTelegramText(withdrawal.status)}</code>
${withdrawal.error_message ? `⚠️ <b>Motif :</b> ${escapeTelegramText(getWithdrawalUserMessage(withdrawal.error_message))}\n` : ''}
📅 <b>Date :</b> ${new Date().toLocaleString('fr-HT')}
    `.trim();

    return await TelegramClient.sendMessage(telegramAccount.telegram_chat_id, message, {
      parse_mode: 'HTML',
    });
  }

  /**
   * Diffuse une annonce ou actualité marketing vers :
   * 1. Le canal public / forum de discussion Kobara (TELEGRAM_COMMUNITY_CHANNEL_ID)
   * 2. ET/OU en message privé à tous les marchands connectés
   */
  static async broadcastAnnouncement(params: {
    title: string;
    subject: string;
    content: string;
    sendToChannel?: boolean;
    sendToMerchantsDirect?: boolean;
  }) {
    const supabase = createAdminClient();
    const channelId = process.env.TELEGRAM_COMMUNITY_CHANNEL_ID || '@KobaraCommunauty';

    const announcementText = `
📢 <b>NOUVELLE ANNONCE KOBARA</b>

📌 <b>${params.subject}</b>

${params.content}

🌐 <i>L'équipe Kobara — https://kobara.app</i>
    `.trim();

    const results = {
      channelSent: false,
      merchantsCount: 0,
    };

    // 1. Publication sur le Canal public / Forum
    if (params.sendToChannel !== false && channelId) {
      try {
        const res = await TelegramClient.sendMessage(channelId, announcementText, {
          parse_mode: 'HTML',
        });
        results.channelSent = res.success;
      } catch (err) {
        console.error('[TelegramNotifier] Failed to post to channel:', err);
      }
    }

    // 2. Envoi direct en message privé aux marchands connectés
    if (params.sendToMerchantsDirect) {
      const { data: accounts } = await supabase
        .from('merchant_telegram_accounts')
        .select('telegram_chat_id')
        .eq('notifications_enabled', true);

      if (accounts && accounts.length > 0) {
        for (const acc of accounts) {
          try {
            await TelegramClient.sendMessage(acc.telegram_chat_id, announcementText, {
              parse_mode: 'HTML',
            });
            results.merchantsCount++;
            await new Promise((r) => setTimeout(r, 100)); // Throttling
          } catch (err) {
            console.error(`[TelegramNotifier] Failed to send to chat ${acc.telegram_chat_id}:`, err);
          }
        }
      }
    }

    return results;
  }
}

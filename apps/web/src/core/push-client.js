import { api } from './api.js';
import { toast } from '../ui/toast.js';

const VAPID_URL = '/api/push/vapid-public-key';

export async function checkPushSubscription() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        return { supported: false };
    }

    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    
    return {
        supported: true,
        active: !!subscription,
        subscription
    };
}

export async function subscribeToPush() {
    try {
        const { key, enabled } = await api.get(VAPID_URL);
        if (!enabled || !key) {
            throw new Error('Push-Dienst ist auf dem Server deaktiviert.');
        }

        const registration = await navigator.serviceWorker.ready;
        
        // Browser-Dialog
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
            throw new Error('Berechtigung für Benachrichtigungen wurde abgelehnt.');
        }

        const subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(key)
        });

        // Backend informieren
        await api.post('/api/push/subscribe', subscription);
        
        toast.success('Benachrichtigungen aktiviert!');
        return true;
    } catch (err) {
        console.error('Push subscription failed:', err);
        toast.error(err.message || 'Push-Aktivierung fehlgeschlagen.');
        return false;
    }
}

export async function unsubscribeFromPush() {
    try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
            await subscription.unsubscribe();
            await api.delete('/api/push/subscribe', { endpoint: subscription.endpoint });
        }
        toast.info('Benachrichtigungen deaktiviert.');
        return true;
    } catch (err) {
        console.error('Push unsubscribe failed:', err);
        return false;
    }
}

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
        .replace(/\-/g, '+')
        .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

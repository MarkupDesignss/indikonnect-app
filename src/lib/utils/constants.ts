// lib/utils/constants.ts

import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { ROUTES as APP_ROUTES } from '@/lib/constants/routes';

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

export const APP_THEME = {
    primary: '#F9C744',
    secondary: '#06101E',
    white: '#FFFFFF',
};

export const ROUTES = {
    customer: {
        login: APP_ROUTES.auth.customer.login,
        register: APP_ROUTES.auth.customer.register,
        verifyOTP: APP_ROUTES.auth.customer.verifyOTP,
        dashboard: APP_ROUTES.customer.dashboard,
    },
    distributor: {
        login: APP_ROUTES.auth.distributor.login,
        register: APP_ROUTES.auth.distributor.register,
        verifyOTP: APP_ROUTES.auth.distributor.verifyOTP,
        onboarding: APP_ROUTES.auth.distributor.register,
        dashboard: APP_ROUTES.distributor.dashboard,
    },
};

export const OTP_CONFIG = {
    length: 6,
    expirySeconds: 300,
    resendCooldown: 30,
    maxAttempts: 3,
};
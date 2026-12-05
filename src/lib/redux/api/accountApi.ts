
import { baseApi } from "@/lib/redux/api/baseApi";

export interface CheckAccountResponse {
    success: boolean;
    customer_login: boolean;
    distributor_login: boolean;
    customer_full_name: string | null;
    distributor_full_name: string | null;
    message?: string;
}

export const accountApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        checkAccount: builder.mutation<CheckAccountResponse, void>({
            query: () => ({
                url: "auth/check-account",
                method: "POST",
                credentials: "include",
                cache: "no-store" as RequestCache,
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                    "Cache-Control": "no-cache",
                },
            }),
        }),
    }),
});

export const {
    useCheckAccountMutation,
} = accountApi;

export default accountApi;

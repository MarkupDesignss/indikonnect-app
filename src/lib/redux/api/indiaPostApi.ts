
import { baseApi } from "@/lib/redux/api/baseApi";

/**
 * India Post Office Details
 */
export interface IndiaPostOffice {
  office_name?: string;
  name?: string;
  office_type_code?: string;
  delivery_office_flag?: boolean | string | number;
  pincode?: number | string;
  office_id?: number | string;
  district?: string;
  state?: string;
  city?: string;
  [key: string]: unknown;
}

export interface IndiaPostPincodeResponse {
  Message?: string;
  Status?: string;
  PostOffice?: IndiaPostOffice[] | null;
}

/**
 * Business Parcel Tariff
 */
export interface IndiaPostTariffParams {
  destinationPincode: string;
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
}

export interface IndiaPostTariffResponse {
  success: boolean;
  message?: string;
  data?: {
    success?: boolean;
    product_code?: string;
    article_type?: string;
    weight?: number;
    chargeable_weight?: number;
    base_tariff?: number;
    cgst?: number;
    sgst?: number;
    total_tax?: number;
    final_amount?: number;
    currency?: string;
    delivery_type?: string;
    [key: string]: unknown;
  };
}

export const indiaPostApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // Direct Postal Pincode API (No baseApi URL)
    getIndiaPostPincode: builder.query<
      IndiaPostPincodeResponse[],
      string
    >({
      query: (pincode) => ({
        url: `https://api.postalpincode.in/pincode/${encodeURIComponent(
          pincode
        )}`,
        method: "GET",
        responseHandler: "json",
      }),
      keepUnusedDataFor: 60,
    }),

    // Business Parcel Tariff API (Laravel baseApi)
    getIndiaPostBusinessParcelTariff: builder.query<
      IndiaPostTariffResponse,
      IndiaPostTariffParams
    >({
      query: ({
        destinationPincode,
        weightGrams,
        lengthCm,
        widthCm,
        heightCm,
      }) => ({
        url: "/shipping/indiapost/tariff/business-parcel",
        method: "GET",
        params: {
          destination_pincode: destinationPincode,
          weight: weightGrams,
          length: lengthCm,
          width: widthCm,
          height: heightCm,
        },
      }),
      keepUnusedDataFor: 30,
    }),
  }),
});

export const {
  useLazyGetIndiaPostPincodeQuery,
  useLazyGetIndiaPostBusinessParcelTariffQuery,
  useGetIndiaPostPincodeQuery,
  useGetIndiaPostBusinessParcelTariffQuery,
} = indiaPostApi;

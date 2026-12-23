import {
  AxiosError,
  AxiosHeaders,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'

/** Błąd Axios z odpowiedzią w formacie błędów API (`{ error: { code, message, details } }`). */
export function apiError(
  status: number,
  code?: string,
  headers: Record<string, string> = {},
  config: Partial<InternalAxiosRequestConfig> = {},
  details: unknown = null,
): AxiosError {
  const requestConfig = { headers: new AxiosHeaders(), ...config } as InternalAxiosRequestConfig
  const response = {
    status,
    data: code ? { error: { code, message: code, details } } : {},
    headers,
    statusText: '',
    config: requestConfig,
  } as AxiosResponse
  return new AxiosError('Request failed', String(status), requestConfig, undefined, response)
}

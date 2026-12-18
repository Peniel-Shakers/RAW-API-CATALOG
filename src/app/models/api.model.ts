export interface ApiConsumer {
  name: string;
  description?: string;
  image?: string;
  category?: string | null;
  ecosystem?: string | null;
  partner?: string | null;
  ownership?: string | null;
  status?: string | null;
  integrationType?: string | null;
  department?: string | null;
  contacts?: {
    business?: string | null;
    technical?: string | null;
    support?: string | null;
  };
  lastUpdate?: string | null;
}

export interface ApiVersion {
  version: string;
  method?: string | null;
  status?: string | null;
  releaseDate?: string | null;
  endpoints: { environment?: string | null; url: string | null }[];
  request?: ApiParameters | null;
  responses?: HttpResponse[];
  soap?: {
    input?: SoapMessage | null;
    output?: SoapMessage | null;
  };
  changes?: string[];
}

export interface SoapMessage {
  standard?: string | null;
  xml?: string | null;
}

export interface HttpResponse {
  status?: number | null;
  type?: string;
  description?: string;
  body?: unknown;
}

export interface ApiParameters {
  bodyRequired?: boolean;
  fields?: {
    location: string;
    name: string;
    type: string;
    required: boolean;
    description?: string;
  }[];
  headers?: Partial<Record<string, string>>;
  path?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: unknown;
}

export interface BankingApi {
  type: 'REST' | 'SOAP';
  id: number;
  name: string;
  description: string;
  consumers: ApiConsumer[];
  category: string;
  versions: ApiVersion[];
}

export interface ConsumerProfile extends ApiConsumer {
  apis: BankingApi[];
  domains: string[];
}

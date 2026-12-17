export interface ApiConsumer {
  name: string;
  description?: string;
  image?: string;
}

export interface ApiUrl {
  version: string;
  link: string;
}

export interface ApiParameters {
  version: string;
  headers?: Partial<Record<string, string>>;
  path?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown> | null;
}

export interface BankingApi {
  id: number;
  name: string;
  description: string;
  consumers: ApiConsumer[];
  method: string | null;
  urls: ApiUrl[];
  params: ApiParameters[];
}

export interface ConsumerProfile extends ApiConsumer {
  apis: BankingApi[];
}

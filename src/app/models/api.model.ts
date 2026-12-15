export interface ApiConsumer {
  name: string;
  description?: string;
  image?: string;
}

export interface BankingApi {
  id: number;
  name: string;
  description: string;
  consumers: ApiConsumer[];
  method: string | null;
  url: string | null;
  params: string[];
}

export interface ConsumerProfile extends ApiConsumer {
  apis: BankingApi[];
}

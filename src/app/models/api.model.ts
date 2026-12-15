export interface BankingApi {
    id: number;
    name: string;
    description: string;
    consumers: string[];
    method: string | null;
    url: string | null;
    params: string[];
}
export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

export interface KeyValue {
  name: string;
  value: string;
}

export interface Scenario {
  id: string;
  name: string;
  status_code: number;
  headers: KeyValue[];
  body: string;
  delay_ms: number;
}

export interface MockInput {
  name: string;
  description: string;
  method: HttpMethod;
  path: string;
  enabled: boolean;
  scenarios: Scenario[];
  active_scenario_id: string | null;
}

export interface Mock extends MockInput {
  id: string;
  created_at: string;
  updated_at: string;
}

export type Outcome = "matched" | "no_match" | "disabled";
export type BodyEncoding = "utf-8" | "base64";

export interface LoggedRequest {
  method: string;
  path: string;
  full_url: string;
  query_params: KeyValue[];
  path_params: Record<string, string>;
  headers: KeyValue[];
  body: string;
  body_encoding: BodyEncoding;
  body_size: number;
  body_truncated: boolean;
  content_type: string | null;
}

export interface LoggedResponse {
  status_code: number;
  headers: KeyValue[];
  body: string;
  body_encoding: BodyEncoding;
  body_size: number;
  body_truncated: boolean;
}

export interface RequestLog {
  id: string;
  timestamp: string;
  outcome: Outcome;
  mock_id: string | null;
  mock_name: string | null;
  scenario_id: string | null;
  scenario_name: string | null;
  request: LoggedRequest;
  response: LoggedResponse;
  execution_time_ms: number;
  is_replay: boolean;
  replayed_from: string | null;
  client_ip: string | null;
}

export interface RequestLogSummary {
  id: string;
  timestamp: string;
  outcome: Outcome;
  method: string;
  path: string;
  query_string: string;
  status_code: number;
  mock_id: string | null;
  mock_name: string | null;
  scenario_name: string | null;
  execution_time_ms: number;
  is_replay: boolean;
  replayed_from: string | null;
}

export interface HistoryPage {
  items: RequestLogSummary[];
  total: number;
  page: number;
  size: number;
}

export interface HistoryFilters {
  page?: number;
  size?: number;
  method?: string;
  status_class?: number;
  outcome?: Outcome;
  mock_id?: string;
  search?: string;
  is_replay?: boolean;
}

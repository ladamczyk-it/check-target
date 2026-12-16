declare module 'caniuse-lite/dist/unpacker/agents' {
  export interface ICaniuseAgent {
    browser: string;
    abbr: string;
    prefix: string;
    type: string;
    usage_global: Record<string, number>;
    versions: (string | null)[];
    release_date: Record<string, number>;
  }

  export const agents: Record<string, ICaniuseAgent>;
}

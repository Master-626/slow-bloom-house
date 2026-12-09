export interface DistCheckResult { base: string; assets: string[]; csp: string }
export declare function checkDist(directory: string, configuredBase?: string): Promise<DistCheckResult>;

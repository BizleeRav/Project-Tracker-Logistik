export type ProviderErrorKind = 'QUOTA' | 'AUTH' | 'NETWORK' | 'BAD_RESPONSE';

export class ProviderError extends Error {
  kind: ProviderErrorKind;
  provider: 'osrm' | 'tomtom' | 'here';

  constructor(
    provider: 'osrm' | 'tomtom' | 'here',
    kind: ProviderErrorKind,
    message: string
  ) {
    super(message);
    this.name = 'ProviderError';
    this.provider = provider;
    this.kind = kind;
  }
}


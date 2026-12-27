interface Access {
  isApproved: boolean;
  isExpired: boolean;
}

const EXPIRES_IN_SECONDS = 21_600;

export class MockSignIn {
  private readonly codes = new Set<string>();
  private readonly tokens = new Map<string, Access>();
  private readonly refreshTokens = new Map<string, string>();
  private readonly wornOut = new Set<string>();
  private readonly nextId: (prefix: string) => string;

  public constructor(nextId: (prefix: string) => string) {
    this.nextId = nextId;
  }

  public newCode(): string {
    const code = this.nextId('code');
    this.codes.add(code);
    return code;
  }

  public exchange(code: string | undefined) {
    return code !== undefined && this.codes.delete(code)
      ? this.issue({ isApproved: false, isExpired: false })
      : null;
  }

  public refresh(refreshToken = '') {
    const previous = this.refreshTokens.get(refreshToken) ?? '';
    const access = this.tokens.get(previous);
    if (!access) {
      return null;
    }
    this.refreshTokens.delete(refreshToken);
    this.tokens.delete(previous);
    return this.issue(access);
  }

  public accessOf(authorization = ''): Access | undefined {
    const token = authorization.replace(/^Bearer /, '');
    return this.wornOut.has(token) ? undefined : this.tokens.get(token);
  }

  public wearOutAll(): void {
    for (const token of this.tokens.keys()) {
      this.wornOut.add(token);
    }
  }

  public expireAll(): void {
    for (const access of this.tokens.values()) {
      access.isExpired = true;
    }
  }

  private issue(access: Access) {
    const token = this.nextId('access');
    const refresh = token.replace('access', 'refresh');
    this.tokens.set(token, access);
    this.refreshTokens.set(refresh, token);
    return {
      access_token: token,
      refresh_token: refresh,
      expires_in: EXPIRES_IN_SECONDS,
      token_type: 'Bearer',
      user_id: 'user_mock',
      client_id: 'mock',
    };
  }
}

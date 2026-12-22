import { Directive, Line, LineType, Section } from 'ssh-config';
import * as keychain from '@app/keychain/keychain';
import { ErrNotFound } from '@app/keychain/error';

export type Options = string |
    'Host' |
    'Match' |
    'AddKeysToAgent' |
    'AddressFamily' |
    'BatchMode' |
    'BindAddress' |
    'BindInterface' |
    'CanonicalDomains' |
    'CanonicalizeFallbackLocal' |
    'CanonicalizeHostname' |
    'CanonicalizeMaxDots' |
    'CanonicalizePermittedCNAMEs' |
    'CASignatureAlgorithms' |
    'CertificateFile' |
    'ChannelTimeout' |
    'CheckHostIP' |
    'Ciphers' |
    'ClearAllForwardings' |
    'Compression' |
    'ConnectionAttempts' |
    'ConnectTimeout' |
    'ControlMaster' |
    'ControlPath' |
    'ControlPersist' |
    'DynamicForward' |
    'EnableEscapeCommandline' |
    'EnableSSHKeysign' |
    'EscapeChar' |
    'ExitOnForwardFailure' |
    'FingerprintHash' |
    'ForkAfterAuthentication' |
    'ForwardAgent' |
    'ForwardX11' |
    'ForwardX11Timeout' |
    'ForwardX11Trusted' |
    'GatewayPorts' |
    'GlobalKnownHostsFile' |
    'GSSAPIAuthentication' |
    'GSSAPIDelegateCredentials' |
    'HashKnownHosts' |
    'HostbasedAcceptedAlgorithms' |
    'HostbasedAuthentication' |
    'HostKeyAlgorithms' |
    'HostKeyAlias' |
    'Hostname' |
    'IdentitiesOnly' |
    'IdentityAgent' |
    'IdentityFile' |
    'IgnoreUnknown' |
    'Include' |
    'IPQoS' |
    'KbdInteractiveAuthentication' |
    'KbdInteractiveDevices' |
    'KexAlgorithms' |
    'KnownHostsCommand' |
    'LocalCommand' |
    'LocalForward' |
    'LogLevel' |
    'LogVerbose' |
    'MACs' |
    'NoHostAuthenticationForLocalhost' |
    'NumberOfPasswordPrompts' |
    'ObscureKeystrokeTiming' |
    'PasswordAuthentication' |
    'PermitLocalCommand' |
    'PermitRemoteOpen' |
    'PKCS11Provider' |
    'Port' |
    'PreferredAuthentications' |
    'ProxyCommand' |
    'ProxyJump' |
    'ProxyUseFdpass' |
    'PubkeyAcceptedAlgorithms' |
    'PubkeyAuthentication' |
    'RekeyLimit' |
    'RemoteCommand' |
    'RemoteForward' |
    'RequestTTY' |
    'RequiredRSASize' |
    'RevokedHostKeys' |
    'SecurityKeyProvider' |
    'SendEnv' |
    'ServerAliveCountMax' |
    'ServerAliveInterval' |
    'SessionType' |
    'SetEnv' |
    'StdinNull' |
    'StreamLocalBindMask' |
    'StreamLocalBindUnlink' |
    'StrictHostKeyChecking' |
    'SyslogFacility' |
    'TCPKeepAlive' |
    'Tag' |
    'Tunnel' |
    'TunnelDevice' |
    'UpdateHostKeys' |
    'User' |
    'UserKnownHostsFile' |
    'VerifyHostKeyDNS' |
    'VersionAddendum' |
    'VisualHostKey' |
    'XAuthLocation';

export type HostOptions = Record<Options, string>;

export default class Host {
    public key: string;
    public hostname: string;
    public port: string;
    public user: string;
    public identityFile: string;
    public localForward: string[];
    public remoteForward: string[];
    public dynamicForward: string[];
    public options: HostOptions;
    public sourceFile: string = '';
    private creds: keychain.Record | null = null;

    public constructor() {
        this.key = '';
        this.hostname = '';
        this.port = '';
        this.user = '';
        this.identityFile = '';
        this.localForward = [];
        this.remoteForward = [];
        this.dynamicForward = [];
        this.options = {};
    }

    public static createFromConfig(h: Section): Host {
        const hh = new Host();
        hh.options = {};
        hh.key = Array.isArray(h.value) ? h.value.map((v) => v.val).join(' ') : String(h.value ?? '');

        for (const nn of h.config ?? []) {
            const node = nn as Line;
            if (node.type === LineType.DIRECTIVE) {
                const c = node as Directive;
                const val = typeof c.value === 'string' ? c.value : String(c.value ?? '');
                switch (c.param.toLowerCase()) {
                    case 'hostname':
                        hh.hostname = val;
                        break;
                    case 'port':
                        hh.port = val;
                        break;
                    case 'user':
                        hh.user = val;
                        break;
                    case 'identityfile':
                        hh.identityFile = val;
                        break;
                    case 'localforward':
                        hh.localForward.push(val);
                        break;
                    case 'remoteforward':
                        hh.remoteForward.push(val);
                        break;
                    case 'dynamicforward':
                        hh.dynamicForward.push(val);
                        break;
                    default:
                        hh.options[c.param] = val;
                }
            }
        }

        return hh;
    }

    public async password(): Promise<string> {
        await this.readKeychain();
        return this.creds?.password ?? '';
    }

    public async privateKey(): Promise<string> {
        await this.readKeychain();
        return this.creds?.privateKey ?? '';
    }

    private async readKeychain(): Promise<void> {
        if (this.creds !== null) {
            return;
        }
        try {
            this.creds = await keychain.Get(this.key);
        } catch (err) {
            if (err instanceof ErrNotFound) {
                this.creds = new keychain.Record();
                return;
            }
            throw err;
        }
    }
}

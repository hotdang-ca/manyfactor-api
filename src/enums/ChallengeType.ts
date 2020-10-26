export enum ChallengeType {
    /** Sent to an Email */
    EMAIL = 'email',

    /** Sent to an SMS */
    SMS = 'sms',

    /** Sent to a device Id */
    NOTIFICATION = 'notification',

    /** Compared with Yubikey SDK . */
    YUBIKEYOTP = 'yubikey-otp',

    /** A FIDO/FIDO2 channenge type. */
    FIDO = 'fido',

    /** A Mobile Device Firebase Notification */
    DEVICE = 'device',
}
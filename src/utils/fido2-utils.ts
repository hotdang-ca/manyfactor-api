const jwkToPem = require('jwk-to-pem');
const cbor = require('cbor');
import base64url from 'base64url';
const url = require('url');

export const fidoResponseToCredentials = (fido2Response: any): [string, number, string] => {
    if (!fido2Response.id)
        throw new Error("id is missing");

    if (!fido2Response.response.attestationObject)
        throw new Error("attestationObject is missing")

    if (!fido2Response.response.clientDataJSON)
        throw new Error("clientDataJSON is missing");

    const clientJsonDecoded = base64url.decode(fido2Response.response.clientDataJSON);
    const clientDataObj = JSON.parse(clientJsonDecoded);
    const challenge = clientDataObj.challenge;

    console.log(`FIDO2 CHALLENGE RESPONSE: ${challenge}`);

    // TODO: validate clientDataObj for claims of authenticity and challenge
    // FOR NOW, WE ARE ACCEPTING ALL CHALLENGES

    const decodedAttestationObject = cbor.decodeFirstSync(Buffer.from(fido2Response.response.attestationObject, 'base64'));
    const authenticatorData = parseAuthenticatorData(decodedAttestationObject.authData);

    const credentialId = authenticatorData.attestedCredentialData.credentialId.toString('base64');
    const publicKey = jwkToPem(authenticatorData.attestedCredentialData.publicKeyJwk);
    const signCount = authenticatorData.signCount;

    return [
        credentialId,
        signCount,
        publicKey,
    ];
}


const parseAuthenticatorData = (authData: any): any => {
    try {
        const authenticatorData: any = {};

        authenticatorData.rpIdHash = authData.slice(0, 32);
        authenticatorData.flags = authData[32];
        authenticatorData.signCount = (authData[33] << 24) | (authData[34] << 16) | (authData[35] << 8) | (authData[36]);

        if (authenticatorData.flags & 64) {
            const attestedCredentialData: any = {};
            // attestedCredentialData.aaguid = uuid.unparse(authData.slice(37, 53)).toUpperCase();
            attestedCredentialData.credentialIdLength = (authData[53] << 8) | authData[54];
            attestedCredentialData.credentialId = authData.slice(55, 55 + attestedCredentialData.credentialIdLength);
            //Public key is the first CBOR element of the remaining buffer
            const publicKeyCoseBuffer = authData.slice(55 + attestedCredentialData.credentialIdLength, authData.length);

            //convert public key to JWK for storage
            attestedCredentialData.publicKeyJwk = coseToJwk(publicKeyCoseBuffer);

            authenticatorData.attestedCredentialData = attestedCredentialData;
        }

        if (authenticatorData.flags & 128) {
            //has extension data

            let extensionDataCbor;

            if (authenticatorData.attestedCredentialData) {
                //if we have attesttestedCredentialData, then extension data is
                //the second element
                extensionDataCbor = cbor.decodeAllSync(authData.slice(55 + authenticatorData.attestedCredentialData.credentialIdLength, authData.length));
                extensionDataCbor = extensionDataCbor[1];
            } else {
                //Else it's the first element
                extensionDataCbor = cbor.decodeFirstSync(authData.slice(37, authData.length));
            }

            authenticatorData.extensionData = cbor.encode(extensionDataCbor).toString('base64');
        }

        return authenticatorData;
    } catch (e) {
        throw new Error("Authenticator Data could not be parsed")
    }
}

const coseToJwk = (cose: any) => {
    try {
        let publicKeyJwk = {};
        const publicKeyCbor = cbor.decodeFirstSync(cose);

        if (publicKeyCbor.get(3) == -7) {
            publicKeyJwk = {
                kty: "EC",
                crv: "P-256",
                x: publicKeyCbor.get(-2).toString('base64'),
                y: publicKeyCbor.get(-3).toString('base64')
            }
        } else if (publicKeyCbor.get(3) == -257) {
            publicKeyJwk = {
                kty: "RSA",
                n: publicKeyCbor.get(-1).toString('base64'),
                e: publicKeyCbor.get(-2).toString('base64')
            }
        } else {
            throw new Error("Unknown public key algorithm");
        }

        return publicKeyJwk;
    } catch (e) {
        throw new Error("Could not decode COSE Key");
    }
}

const validateClientData = (clientData: any, type: string) => {
    // if (clientData.type !== type)
    //     throw new Error("collectedClientData type was expected to be " + type);

    // // Does origin exist?
    // let origin;
    // try {
    //     origin = url.parse(clientData.origin);
    // } catch (e) {
    //     throw new Error("Invalid origin in collectedClientData");
    // }

    // // Is host us?
    // if (origin.hostname !== hostname)
    //     throw new Error("Invalid origin in collectedClientData. Expected hostname " + hostname);

    // if (hostname !== "localhost" && origin.protocol !== "https:")
    //     throw new Error("Invalid origin in collectedClientData. Expected HTTPS protocol.");

    // let decodedChallenge;
    // try {
    //     decodedChallenge = jwt.verify(base64url.decode(clientData.challenge), jwt_secret);
    // } catch (err) {
    //     throw new Error("Invalid challenge in collectedClientData");
    // }
};
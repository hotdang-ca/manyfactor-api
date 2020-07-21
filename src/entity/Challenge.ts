import {
    Column,
    PrimaryGeneratedColumn,
    Entity,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from "typeorm";

import { ChallengeType } from "../enums/ChallengeType";

// TODO: implement expiration
@Entity()
export class Challenge {
    @PrimaryGeneratedColumn('uuid')
    public id: string;

    @Column()
    public type: ChallengeType;

    /**
     * The destination for the challenge type.
     * If SMS, the number,
     * If EMAIL, the email address
     * If FIDO, the email address
     * If NOTIFICATION, the deviceId
     */
    @Column()
    @Index()
    public destination: string;

    /**
     * The subject; usually a UserId
     */
    @Column()
    @Index()
    public sub: string;

    /**
     * Challenge response. The code being used to challenge against
     */
    @Column()
    public challenge?: string;

    /**
     * If using HOTP, the counter used on the challenge
     */
    @Column()
    public hotpCounter?: number;

    @CreateDateColumn()
    public createdAt: Date;

    @UpdateDateColumn()
    public updatedAt: Date;
}
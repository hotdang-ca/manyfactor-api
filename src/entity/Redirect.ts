import {
    Column,
    PrimaryGeneratedColumn,
    Entity,
    CreateDateColumn,
    UpdateDateColumn,
    OneToOne,
    Index,
    ManyToOne,
} from "typeorm";

import { ChallengeType } from "../enums/ChallengeType";
import { User } from "./User";

// TODO: implement expiration
@Entity()
export class Redirect {
    @PrimaryGeneratedColumn('uuid')
    public id: string;

    @Column()
    public sourceType: ChallengeType;

    /**
     * The source for the 2fa.
     * If SMS, the number,
     * If EMAIL, the email address
     * If NOTIFICATION, the deviceId
     */
    @Column()
    @Index()
    public source: string;

    @Column()
    public destinationType: ChallengeType;

    /**
     * The destination for the 2fa.
     * If SMS, the number,
     * If EMAIL, the email address
     * If NOTIFICATION, the deviceId
     */
    @Column()
    @Index()
    public destination: string;

    @ManyToOne(type => User, user => user.redirects)
    public user: User;

    @CreateDateColumn()
    public createdAt: Date;

    @UpdateDateColumn()
    public updatedAt: Date;
}
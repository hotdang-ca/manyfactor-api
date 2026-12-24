import {
    Column,
    PrimaryGeneratedColumn,
    Entity,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
    ManyToOne,
} from "typeorm";

import { DestinationType } from "../enums/DestinationType";
import { User } from "./User";
import { SourceType } from "../enums/SourceType";

// TODO: implement expiration
@Entity()
export class Redirect {
    @PrimaryGeneratedColumn('uuid')
    public id: string;

    @Column()
    public name: string;

    @Column()
    public sourceType: SourceType;

    /**
     * The source for the 2fa.
     * If SMS, the number,
     * If EMAIL, the email address
     * If NOTIFICATION, the deviceId
     */
    @Column()
    @Index()
    public source: string;

    /**
     * The secondary source (for a shared provider).
     * This is, eg, the number that a shared provider uses
     */
    @Column({ nullable: true })
    @Index()
    public sharedSecondarySource: string;

    @Column()
    public destinationType: DestinationType;

    /**
     * The destination for the 2fa.
     * If SMS, the number,
     * If EMAIL, the email address
     * If NOTIFICATION, the deviceId
     */
    @Column()
    @Index()
    public destination: string;

    @ManyToOne(() => User, user => user.redirects)
    public user: User;

    @CreateDateColumn()
    public createdAt: Date;

    @UpdateDateColumn()
    public updatedAt: Date;
}
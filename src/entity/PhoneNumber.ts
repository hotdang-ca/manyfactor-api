import {
    Column,
    PrimaryGeneratedColumn,
    Entity,
    CreateDateColumn,
    UpdateDateColumn,
    ManyToOne,
} from "typeorm";

import { User } from "./User";

// TODO: implement expiration
@Entity()
export class PhoneNumber {
    @PrimaryGeneratedColumn('uuid')
    public id: string;

    /**
     * The Twilio sid
     */
    @Column()
    public sid: string;

    /**
     * The user owning this number
     */
    @ManyToOne(type => User, user => user.phoneNumbers)
    public user: User;

    @Column()
    public phoneNumber: string;

    @CreateDateColumn()
    public createdAt: Date;

    @UpdateDateColumn()
    public updatedAt: Date;
}
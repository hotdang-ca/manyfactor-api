import {
    Column,
    PrimaryGeneratedColumn,
    Entity,
    CreateDateColumn,
    UpdateDateColumn,
    OneToOne,
    Index,
} from "typeorm";

// import { Role } from "../enums/Role";

import { User } from "./User";

@Entity()
export class Credential {
    @PrimaryGeneratedColumn('uuid')
    public id: string;

    /**
     * An email address, when Email is a factor.
     * Also, the primary identity of the user.
     */
    @Index({ unique: true })
    @Column()
    public email: string;

    /**
     * An SMS number, when SMS is a factor
     */
    @Column({ nullable: true })
    public sms?: string;

    /**
     * A yubikey identifier
     */
    @Column({ nullable: true })
    public yubikeyIdentifier?: string;

    /**
     * A device ID, when device is a factor
     */
    @Column({ nullable: true })
    public deviceId?: string;

    @Column({ nullable: true })
    public fidoCredentialId: string;

    @Column({ nullable: true })
    public fidoCounter?: string; // todo: consider storing in a different table, linked by id
    
    @Column({ nullable: true })
    public fidoPublicKey?: string;  // todo: consider storing in a different table, linked by id

    // specify inverse side as a second parameter
    @OneToOne(type => User, user => user.credential) 
    user: User;

    @CreateDateColumn()
    public createdAt: Date;

    @UpdateDateColumn()
    public updatedAt: Date;
}
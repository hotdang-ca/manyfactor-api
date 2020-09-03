import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    OneToOne,
    JoinColumn,
    CreateDateColumn,
    OneToMany,
    ManyToMany,
} from "typeorm";
import { Credential } from './Credential';
import { Redirect } from "./Redirect";
import { ChallengeType } from "../enums/ChallengeType";
import { PhoneNumber } from "./PhoneNumber";
import { SharedPhoneNumber } from "./SharedPhoneNumber";

@Entity()
export class User {
    @PrimaryGeneratedColumn('uuid')
    public id: string;

    @Column()
    public firstName: string;

    @Column()
    public lastName: string;

    @OneToOne(type => Credential, credential => credential.user)
    @JoinColumn()
    credential: Credential;

    @OneToMany(type => Redirect, redirect => redirect.user)
    public redirects: Redirect[];
    
    /**
     * Phone numbers provisioned by the user
    */
    @OneToMany(type => PhoneNumber, phoneNumber => phoneNumber.user)
    public phoneNumbers: PhoneNumber[];
    
    @Column({
        default: ChallengeType.EMAIL,
    })
    public preferredLoginMethod: ChallengeType;

    @Column({
        nullable: true,
    })
    public additionalLoginMethod?: ChallengeType;

    @ManyToMany(type => SharedPhoneNumber, sharedPhoneNumber => sharedPhoneNumber.users)
    public sharedPhoneNumbers: SharedPhoneNumber[];
    
    @CreateDateColumn()
    public createdAt: Date;

    @CreateDateColumn()
    public updatedAt: Date;
}
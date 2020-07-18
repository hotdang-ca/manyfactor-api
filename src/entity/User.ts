import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    OneToOne,
    JoinColumn,
    CreateDateColumn,
    OneToMany,
} from "typeorm";
import { Credential } from './Credential';
import { Redirect } from "./Redirect";
import { ChallengeType } from "../enums/ChallengeType";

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
    
    @Column({
        default: ChallengeType.EMAIL,
    })
    public preferredLoginMethod: ChallengeType;

    @Column({
        nullable: true,
    })
    public additionalLoginMethod?: ChallengeType;

    @CreateDateColumn()
    public createdAt: Date;

    @CreateDateColumn()
    public updatedAt: Date;
}
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToMany, JoinTable } from "typeorm";
import { User } from "./User";

@Entity()
export class SharedPhoneNumber {
    @PrimaryGeneratedColumn('uuid')
    public id: string;

    @Column()
    public phoneNumber: string;

    @Column()
    public providerDescription: string;

    @Column()
    public locationDescription: string;
    
    @Column()
    public ExpiresAt: Date;

    @ManyToMany(type => User, user => user.sharedPhoneNumbers)
    @JoinTable()
    public users: User[];

    @CreateDateColumn()
    public createdAt: Date;

    @CreateDateColumn()
    public updatedAt: Date;
}
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from "typeorm";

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

    @CreateDateColumn()
    public createdAt: Date;

    @CreateDateColumn()
    public updatedAt: Date;
}
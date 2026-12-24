import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity()
export class Device {
    @PrimaryGeneratedColumn('uuid')
    public id: string;

    @Column({ nullable: true})
    public name: string;

    @Column({ nullable: true }) // initially null because registration of a token happens afterward
    public firebaseToken: string;

    @CreateDateColumn()
    public createdAt: Date;

    @CreateDateColumn()
    public updatedAt: Date;
    
    @Column({ type: 'uuid', nullable: true })
    public userId: string;
}
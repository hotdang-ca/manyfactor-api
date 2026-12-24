import { Column, Entity, PrimaryColumn } from 'typeorm';
import { SourceType } from '../enums/SourceType';

@Entity()
export class TwoFactorRequest {
    @PrimaryColumn('uuid')
    id: string;

    @Column('uuid')
    redirectId: string;

    @Column()
    sourceType: SourceType;

    @Column()
    sender: string;

    @Column('timestamptz')
    receivedAt: Date;

    @Column('timestamptz')
    expiresAt: Date;

    @Column('varchar')
    status: 'held' | 'delivered' | 'expired';
}

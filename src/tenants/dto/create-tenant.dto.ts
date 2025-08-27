import { IsNotEmpty, IsOptional, Matches, MaxLength } from 'class-validator';


export class CreateTenantDto {
@IsNotEmpty()
@MaxLength(80)
name!: string;


// Slug used in URLs and as schema suffix
@IsNotEmpty()
@Matches(/^[a-z0-9-]+$/)
slug!: string;


// Whether to seed default data in the tenant schema
@IsOptional()
seed?: boolean = true;
}
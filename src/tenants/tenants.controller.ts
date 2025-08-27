import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { TenantsService } from './tenants.service';
import { CreateTenantDto } from './dto/create-tenant.dto';


@Controller('tenants')
export class TenantsController {
constructor(private readonly tenantsService: TenantsService) {}


@Get()
async list() {
return this.tenantsService.listTenants();
}


@Post()
async create(@Body() dto: CreateTenantDto) {
return this.tenantsService.createTenant(dto);
}


@Post(':slug/seed')
async seed(@Param('slug') slug: string) {
return this.tenantsService.seedTenantBySlug(slug);
}
}
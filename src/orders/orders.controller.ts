import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { CreateCouponDto } from './dto/create-coupon.dto.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { ReviewOrderDto } from './dto/review-order.dto.js';
import { SubmitReceiptDto } from './dto/submit-receipt.dto.js';
import { OrdersService } from './orders.service.js';

@ApiTags('Orders & Coupons')
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('coupons')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a discount coupon (Admin only)' })
  createCoupon(@Body() dto: CreateCouponDto) {
    return this.ordersService.createCoupon(dto);
  }

  @Get('coupons')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all coupons (Admin only)' })
  listCoupons() {
    return this.ordersService.listCoupons();
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create an order for a course or live class (optional coupon)',
  })
  createOrder(@CurrentUser() user: JwtPayload, @Body() dto: CreateOrderDto) {
    return this.ordersService.createOrder(user.sub, dto);
  }

  @Get('my')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List current user orders' })
  getMyOrders(@CurrentUser() user: JwtPayload) {
    return this.ordersService.getMyOrders(user.sub);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all orders with optional status filter (Admin)' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['pending', 'pending_approval', 'paid', 'rejected'],
  })
  listAllOrders(@Query('status') status?: string) {
    return this.ordersService.listAllOrders(status);
  }

  @Patch(':id/receipt')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Submit card-to-card receipt URL (sets status to pending_approval)',
  })
  submitReceipt(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: SubmitReceiptDto,
  ) {
    return this.ordersService.submitReceipt(id, user.sub, dto);
  }

  @Patch(':id/review')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Approve (paid + auto fulfillment) or reject an order (Admin only)',
  })
  reviewOrder(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewOrderDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.ordersService.reviewOrder(id, dto, admin.sub);
  }
}

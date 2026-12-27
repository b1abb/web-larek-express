import { IOrder, IOrderResult, ServerResponse, UserLoginBodyDto, UserRegisterBodyDto, UserResponse, UserResponseToken } from '@types';
import { createAsyncThunk } from '../../hooks';

export const createOrder = createAsyncThunk<IOrderResult, IOrder>(
	'products/createOrder',
	(orderData, { extra: { orderProducts } }) => {
		return orderProducts(orderData);
	}
);

export const checkUserAuth = createAsyncThunk<UserResponse, void>(
	`user/checkUserAuth`,
	async (_, { extra: api }) => {
		return await api.getUser();
	}
);

export const registerUser = createAsyncThunk<
	UserResponseToken,
	UserRegisterBodyDto
>(`user/registerUser`, async (dataUser, { extra: api }) => {
	return api.registerUser(dataUser);
});

export const loginUser = createAsyncThunk<
	UserResponseToken,
	UserLoginBodyDto
>(`user/loginUser`, async (dataUser, { extra: api }) => {
	return api.loginUser(dataUser);
});

export const logoutUser = createAsyncThunk<
	ServerResponse<unknown>,
	void
>(`user/logoutUser`, async (_, { extra: api }) => {
	return api.logoutUser();
});

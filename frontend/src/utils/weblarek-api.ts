import { API_URL, CDN_URL } from '@constants';

import { IFile, IOrder, IOrderResult, IProduct, ServerResponse, UserLoginBodyDto, UserRegisterBodyDto, UserResponse, UserResponseToken } from '@types';


export const enum RequestStatus {
	Idle = 'idle',
	Loading = 'loading',
	Success = 'success',
	Failed = 'failed',
}


export type ApiListResponse<Type> = {
	total: number;
	items: Type[];
};

class Api {
	private readonly baseUrl: string;
	protected options: RequestInit;
	protected accessToken?: string;
	private csrfRequest?: Promise<{ csrfToken: string }>;
	private refreshRequest?: Promise<UserResponseToken>;

	constructor(baseUrl: string, options: RequestInit = {}) {
		this.baseUrl = baseUrl;
		this.options = {
			headers: {
				...((options.headers as object) ?? {}),

			},
		};
	}

	protected handleResponse<T>(response: Response): Promise<T> {
		return response.ok
			? response.json()
			: response
				.json()
				.then(err => Promise.reject({ ...err, statusCode: response.status }));
	}

	protected async request<T>(endpoint: string, options: RequestInit) {
		const headers = new Headers(options.headers ?? this.options.headers);
		if (options.method && options.method !== 'GET') {
			const { csrfToken } = await this.getCsrfToken();
			headers.set('X-CSRF-Token', csrfToken);
		}
		const res = await fetch(`${this.baseUrl}${endpoint}`, {
			...this.options,
			...options,
			credentials: 'include',
			headers,
		});
		return this.handleResponse<T>(res);
	}

	private getCsrfToken() {
		this.csrfRequest ??= this.request<{ csrfToken: string }>('/auth/csrf', { method: 'GET' })
			.finally(() => { this.csrfRequest = undefined; });
		return this.csrfRequest;
	}

	private refreshToken() {
		this.refreshRequest ??= this.request<UserResponseToken>('/auth/token', { method: 'POST' })
			.then(this.saveSession)
			.finally(() => { this.refreshRequest = undefined; });
		return this.refreshRequest;
	}

	protected saveSession = (session: UserResponseToken) => {
		this.accessToken = session.accessToken;
		return session;
	};

	protected requestWithRefresh = async <T>(endpoint: string, options: RequestInit) => {
		const headers = new Headers(options.headers);
		const attemptedToken = this.accessToken;
		if (attemptedToken) headers.set('Authorization', `Bearer ${attemptedToken}`);
		try {
			return await this.request<T>(endpoint, { ...options, headers });
		} catch (error) {
			if (!error || typeof error !== 'object' || !('statusCode' in error) || error.statusCode !== 401) {
				throw error;
			}
			if (this.accessToken === attemptedToken) await this.refreshToken();
			headers.set('Authorization', `Bearer ${this.accessToken}`);
			return this.request<T>(endpoint, { ...options, headers });
		}
	};
}

export interface IWebLarekAPI {
	getProductList: () => Promise<IProduct[]>;
	getProductItem: (id: string) => Promise<IProduct>;
	orderProducts: (order: IOrder) => Promise<IOrderResult>;
}

export class WebLarekAPI extends Api implements IWebLarekAPI {
	readonly cdn: string;

	constructor(cdn: string, baseUrl: string, options?: RequestInit) {
		super(baseUrl, options);
		this.cdn = cdn;
	}

	getProductItem = (id: string): Promise<IProduct> => {
		return this.request<IProduct>(`/product/${id}`, { method: 'GET' }).then((data: IProduct) => ({
			...data,
			image: {
				...data.image,
				fileName: this.cdn + data.image.fileName,
			}
		}));
	};

	getProductList = (): Promise<IProduct[]> => {
		return this.request<ApiListResponse<IProduct>>('/product', { method: 'GET' }).then((data: ApiListResponse<IProduct>) =>
			data.items.map(item => ({
				...item,
				image: {
					...item.image,
					fileName: this.cdn + item.image.fileName,
				}
			}))
		);
	};

	orderProducts = (order: IOrder): Promise<IOrderResult> => {
		return this.request<IOrderResult>('/order', {
			method: 'POST',
			body: JSON.stringify(order),
			headers: {
				'Content-Type': 'application/json',
			}
		}).then((data: IOrderResult) => data);
	};

	loginUser = (data: UserLoginBodyDto) => {
		return this.request<UserResponseToken>('/auth/login', {
			method: 'POST',
			body: JSON.stringify(data),
			headers: {
				'Content-Type': 'application/json',
			},
		}).then(this.saveSession);
	};

	registerUser = (data: UserRegisterBodyDto) => {
		return this.request<UserResponseToken>('/auth/register', {
			method: 'POST',
			body: JSON.stringify(data),
			headers: {
				'Content-Type': 'application/json',
			},
		}).then(this.saveSession);
	};

	getUser = () => {
		return this.requestWithRefresh<UserResponse>('/auth/user', {
			method: 'GET',
		});
	};

	logoutUser = () => {
		return this.request<ServerResponse<unknown>>('/auth/logout', { method: 'POST' })
			.then((result) => {
				this.accessToken = undefined;
				return result;
			});
	};

	createProduct = (data: Omit<IProduct, '_id'>)  =>  {
		return this.requestWithRefresh<IProduct>('/product', {
			method: 'POST',
			body: JSON.stringify(data),
			headers: {
				'Content-Type': 'application/json',
			}
		}).then((data: IProduct) => ({
			...data,
			image: {
				...data.image,
				fileName: this.cdn + data.image.fileName,
			}
		}));
	};

	uploadFile = (data: FormData) => {
		return this.requestWithRefresh<IFile>('/upload', {
			method: 'POST',
			body: data,
			headers: {
			}
		}).then((data) => ({
			...data,
			fileName: data.fileName,
		}));
	};

	updateProduct = (data: Partial<Omit<IProduct, '_id'>>, id: string) => {
		return this.requestWithRefresh<IProduct>(`/product/${id}`, {
			method: 'PATCH',
			body: JSON.stringify(data),
			headers: {
				'Content-Type': 'application/json',
			}
		}).then((data: IProduct) => ({
			...data,
			image: {
				...data.image,
				fileName: this.cdn + data.image.fileName,
			}
		}));
	};

	deleteProduct = (id: string) => {
		return this.requestWithRefresh<IProduct>(`/product/${id}`, {
			method: 'DELETE',
			headers: {
			}
		});
	};
}


export default new WebLarekAPI(CDN_URL, API_URL);
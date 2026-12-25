class HargaController < ApplicationController
  def create
    total=params[:total].to_i; persen=params[:persen].to_i; opsi=params[:opsi]
    diskon=total*persen/100+(opsi ? 5000 : 0)
    LogHarga.create!(total: total, diskon: diskon)
    render json: { total: total-diskon }
  end
end
# routes: post '/api/harga', to: 'harga#create'
